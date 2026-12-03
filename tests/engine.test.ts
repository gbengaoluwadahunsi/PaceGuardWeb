import { describe, expect, it } from 'vitest';
import { analyze } from '../web/src/core/engine';
import { buildRules, DEFAULT_COMMITMENTS } from '../web/src/core/data/constitution';
import { generate, SEED } from '../web/src/core/simulator';
import type { AnalysisResult } from '../web/src/core/types';

const BASE_TIME = Date.parse('2026-12-18T09:00:00.000Z');

function run(name: 'calm' | 'escalation'): AnalysisResult {
  const scenario = generate(name, { seed: SEED, baseTime: BASE_TIME });
  const trades = [...scenario.history, ...scenario.current].sort(
    (a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
  );
  return analyze({
    trades,
    constitution: { rules: buildRules(DEFAULT_COMMITMENTS) },
    sessionId: scenario.meta.currentSessionId,
    currency: 'USD',
    now: trades[trades.length - 1].openedAt,
    minSample: 20,
  });
}

describe('PaceGuard deterministic demo scenarios', () => {
  it('builds a ready baseline from the 26 history trades', () => {
    const result = run('escalation');
    expect(result.baseline.status).toBe('ready');
    expect(result.baseline.sampleCount).toBe(26);
  });

  it('triggers the 7 risk commitments in the escalation scenario', () => {
    const result = run('escalation');
    expect(result.summary.breachCount).toBeGreaterThanOrEqual(7);
    const ruleIds = result.events.map((e) => e.ruleId);
    expect(ruleIds).toEqual(
      expect.arrayContaining([
        'daily_loss_limit',
        'extended_session',
        'loss_streak_pause',
        'max_stake',
        'post_loss_stake_escalation',
        'rapid_re_entry',
        'trade_frequency',
      ])
    );
  });

  it('attaches observable evidence to every triggered event', () => {
    const result = run('escalation');
    for (const event of result.events) {
      expect(event.evidence.length).toBeGreaterThan(0);
      expect(event.dedupeKey.length).toBeGreaterThan(0);
      expect(event.engineVersion).toBe('pg-engine-1.0.0');
      expect(event.ruleVersion).toBe('rule-1.0.0');
    }
  });

  it('triggers no breaches in the calm scenario', () => {
    const result = run('calm');
    expect(result.summary.breachCount).toBe(0);
    expect(result.summary.behaviouralState).toBe('stable');
    expect(
      result.summary.positiveCount + result.summary.trendCount
    ).toBe(result.summary.triggeredCount);
  });

  it('is deterministic for identical inputs', () => {
    const first = run('escalation');
    const second = run('escalation');
    expect(JSON.stringify(first.evaluations)).toBe(
      JSON.stringify(second.evaluations)
    );
    expect(JSON.stringify(first.summary)).toBe(JSON.stringify(second.summary));
    expect(JSON.stringify(first.features)).toBe(JSON.stringify(second.features));
  });
});
