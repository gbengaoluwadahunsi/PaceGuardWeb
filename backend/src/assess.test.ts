import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { generate, SEED } from './sdk/simulator';
import { buildReplay, fingerprint } from './sdk/replay';

let app: FastifyInstance;

beforeAll(async () => {
  const { buildApp } = await import('./app.js');
  app = await buildApp();
});

afterAll(async () => {
  await app?.close();
});

function escalationTrades() {
  const sc = generate('escalation', {
    seed: SEED,
    baseTime: Date.parse('2026-12-18T09:00:00.000Z'),
  });
  return [...sc.history, ...sc.current];
}

describe('POST /v1/assess', () => {
  it('returns deterministic evidence for a session', async () => {
    const trades = escalationTrades();
    const response = await app.inject({
      method: 'POST',
      url: '/v1/assess',
      payload: {
        trades,
        sessionId: 'sim-session-current',
        timezone: 'UTC',
      },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    const expected = buildReplay('escalation', {
      maxStake: 2,
      dailyLossLimit: 8,
      maxTradesPerHour: 10,
      lossStreak: 3,
      stakeRatio: 1.5,
      minReentrySeconds: 60,
      maxSessionMinutes: 45,
    }).frames.at(-1)!;

    expect(body).toMatchObject({ ok: true, readOnly: true });
    expect(body.fingerprint).toBe(fingerprint(expected.result));
    expect(body.summary.breachCount).toBe(7);
    expect(body.evaluations).toHaveLength(expected.result.evaluations.length);
    expect(body.agents.version).toBe('pg-agents-1.0.0');
    expect(body.agents.findings).toHaveLength(4);
    expect(body.agents.findings.every((f: { triggered: boolean }) => f.triggered)).toBe(true);
  });

  it('replays identically on a second call', async () => {
    const payload = { trades: escalationTrades(), sessionId: 'sim-session-current' };
    const a = await app.inject({ method: 'POST', url: '/v1/assess', payload });
    const b = await app.inject({ method: 'POST', url: '/v1/assess', payload });
    expect(a.json().fingerprint).toBe(b.json().fingerprint);
  });

  it('rejects malformed requests', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/assess',
      payload: { trades: [{ id: 'only-an-id' }] },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ ok: false, error: 'invalid_request' });
  });

  it('refuses to mix simulated and non-simulated trades', async () => {
    const trades = escalationTrades();
    const response = await app.inject({
      method: 'POST',
      url: '/v1/assess',
      payload: {
        trades: [...trades.slice(0, 2), { ...trades[2], simulated: false }],
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      ok: false,
      error: 'mixed_simulated_and_live_trades',
    });
  });

  it('adds CORS headers and enforces an optional API key', async () => {
    const { buildApp } = await import('./app.js');
    const guarded = await buildApp({ apiKey: 'secret-key', corsOrigin: 'https://broker.example' });
    try {
      const preflight = await guarded.inject({ method: 'OPTIONS', url: '/v1/assess' });
      expect(preflight.statusCode).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe('https://broker.example');

      const denied = await guarded.inject({
        method: 'POST',
        url: '/v1/assess',
        payload: { trades: escalationTrades() },
      });
      expect(denied.statusCode).toBe(401);

      const allowed = await guarded.inject({
        method: 'POST',
        url: '/v1/assess',
        headers: { authorization: 'Bearer secret-key' },
        payload: { trades: escalationTrades(), sessionId: 'sim-session-current' },
      });
      expect(allowed.statusCode).toBe(200);
    } finally {
      await guarded.close();
    }
  });
});
