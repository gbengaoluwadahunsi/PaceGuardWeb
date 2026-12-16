import { describe, expect, it } from 'vitest';
import { analyze } from '../src/sdk/engine';
import { buildRules, DEFAULT_COMMITMENTS } from '../src/sdk/data/constitution';
import { generate, SEED } from '../src/sdk/simulator';
import {
  auditEventsCsv,
  buildAuditReport,
  sealAuditReport,
} from '../src/sdk/lib/auditReport';
import type { AppState, Constitution } from '../src/sdk/types';

const BASE_TIME = Date.parse('2026-12-18T09:00:00.000Z');

function makeState(): AppState {
  const scenario = generate('escalation', { seed: SEED, baseTime: BASE_TIME });
  const trades = [...scenario.history, ...scenario.current].sort(
    (a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt)
  );
  const active: Constitution = {
    id: 'const-1',
    name: 'Test Constitution',
    version: 1,
    status: 'active',
    intent: 'Stay within my limits.',
    commitments: DEFAULT_COMMITMENTS,
    rules: buildRules(DEFAULT_COMMITMENTS),
    activatedAt: new Date(BASE_TIME).toISOString(),
    createdAt: new Date(BASE_TIME).toISOString(),
  };
  const result = analyze({
    trades,
    constitution: { rules: active.rules },
    sessionId: scenario.meta.currentSessionId,
    currency: 'USD',
    timezone: 'UTC',
    now: trades[trades.length - 1].openedAt,
    minSample: 20,
  });
  const events = result.events.map((e, i) => ({
    ...e,
    id: `evt-${i + 1}`,
    constitutionId: active.id,
    constitutionVersion: active.version,
  }));
  return {
    version: 1,
    profile: {
      name: 'Test',
      timezone: 'UTC',
      onboarded: true,
      consentAt: new Date(BASE_TIME).toISOString(),
      currency: 'USD',
    },
    constitutions: [active],
    activeConstitutionId: active.id,
    trades,
    sessions: [],
    events,
    interventions: [],
    cooldowns: [],
    notifications: [],
    simulator: { seed: SEED, scenario: 'escalation', lastRun: null },
    deriv: null,
    analysis: {
      engineVersion: result.engineVersion,
      baseline: result.baseline,
      features: result.features,
      evaluations: result.evaluations,
      summary: result.summary,
      context: result.context,
    },
    settings: { notifications: true },
    meta: {
      createdAt: new Date(BASE_TIME).toISOString(),
      updatedAt: new Date(BASE_TIME).toISOString(),
    },
  };
}

describe('broker audit report', () => {
  it('labels simulated data, carries evidence and pins engine/rule versions', () => {
    const report = buildAuditReport(makeState(), {
      generatedAt: '2026-12-18T10:00:00.000Z',
    });
    expect(report.reportVersion).toBe('audit-report-v1');
    expect(report.dataClassification.label).toBe('SIMULATED DATA');
    expect(report.dataClassification.containsSimulated).toBe(true);
    expect(report.validation.realMoneyAccepted).toBe(false);
    expect(report.events.length).toBeGreaterThan(0);
    for (const event of report.events) {
      expect(event.evidence.length).toBeGreaterThan(0);
      expect(event.engineVersion).toBe('pg-engine-1.0.0');
      expect(event.ruleVersion).toBe('rule-1.1.0');
      expect(event.simulated).toBe(true);
    }
    expect(report.constitution.active?.version).toBe(1);
    expect(report.trades.every((t) => t.simulated)).toBe(true);
    expect(report.sessions.length).toBeGreaterThan(0);
  });

  it('seals the report with a deterministic SHA-256 digest that changes with the data', async () => {
    const state = makeState();
    const generatedAt = '2026-12-18T10:00:00.000Z';
    const a = await sealAuditReport(state, { generatedAt });
    const b = await sealAuditReport(makeState(), { generatedAt });
    expect(a.integrity.algorithm).toBe('SHA-256');
    expect(a.integrity.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(a.integrity.digest).toBe(b.integrity.digest);

    const changed = makeState();
    changed.trades[0] = { ...changed.trades[0], profit: changed.trades[0].profit + 0.01 };
    const c = await sealAuditReport(changed, { generatedAt });
    expect(c.integrity.digest).not.toBe(a.integrity.digest);
  });

  it('exports one CSV row per evidence item with the event version fields', async () => {
    const state = makeState();
    const report = await sealAuditReport(state, {
      generatedAt: '2026-12-18T10:00:00.000Z',
    });
    const csv = auditEventsCsv(report);
    const lines = csv.trim().split('\n');
    const evidenceCount = report.events.reduce((n, e) => n + Math.max(1, e.evidence.length), 0);
    expect(lines).toHaveLength(evidenceCount + 1);
    expect(lines[0]).toContain('metric,observed_value,comparison_value');
    expect(csv).toContain('rule-1.1.0');
    expect(csv).toContain('daily_loss_limit');
  });
});
