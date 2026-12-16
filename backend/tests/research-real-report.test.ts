import { describe, expect, it } from 'vitest';
import { generate, SEED } from '../src/sdk/simulator';
import { DEFAULT_COMMITMENTS, buildRules, CORE_COMMITMENT_TYPES } from '../src/sdk/data/constitution';
import { calibrationFor, CALIBRATION_SOURCE } from '../src/sdk/lib/calibration';
import { analyze } from '../src/sdk/engine';
import type { Trade } from '../src/sdk/types';
import {
  buildRealValidationReport,
  mergeRealValidationReports,
  renderRealValidationMarkdown,
} from '../research/src/realReport';

describe('per-rule calibration transparency', () => {
  it('covers all seven commitments and labels the source as SIMULATED', () => {
    expect(CALIBRATION_SOURCE).toContain('SIMULATED');
    for (const ruleId of CORE_COMMITMENT_TYPES) {
      const cal = calibrationFor(ruleId);
      expect(cal).not.toBeNull();
      expect(cal!.alertPrecision).toBeGreaterThanOrEqual(0);
      expect(cal!.alertPrecision).toBeLessThanOrEqual(1);
    }
  });

  it('reports the loss-streak rule below the episode base rate as a weak prompt', () => {
    const cal = calibrationFor('loss_streak_pause')!;
    expect(cal.alertPrecision).toBeLessThan(0.134);
    expect(cal.note).toContain('Outcome-based');
    expect(cal.note).toContain('early warning');
  });
});

describe('real Demo-data validation report', () => {
  const scenario = generate('escalation', {
    seed: SEED,
    baseTime: Date.parse('2026-12-18T09:00:00.000Z'),
  });
  const demo = (list: Trade[]): Trade[] =>
    list.map((t) => ({ ...t, source: 'deriv' as const, simulated: false }));

  it('reports observable rule crossings on Demo data and states its limits', () => {
    const trades = demo([...scenario.history, ...scenario.current]);
    const report = buildRealValidationReport(trades, DEFAULT_COMMITMENTS, {
      generatedAt: '2026-12-18T10:00:00.000Z',
      minTradesForStats: 10,
    });
    expect(report.reportVersion).toBe('demo-validation-v1');
    expect(report.dataSource.label).toContain('DEMO');
    expect(report.dataSource.labelsAvailable).toBe(false);
    expect(report.totals.trades).toBe(trades.length);
    expect(report.totals.alerts).toBeGreaterThan(0);
    expect(report.perRule.reduce((n, r) => n + r.alerts, 0)).toBe(report.totals.alerts);
    expect(report.limitations.join(' ')).toContain('real-money behaviour is untested');
    expect(report.limitations.join(' ')).toContain('precision and recall cannot be computed');
    const md = renderRealValidationMarkdown(report);
    expect(md).toContain('DERIV DEMO DATA (NOT REAL MONEY)');
    expect(md).toContain('Limitations');
  });

  it('marks small exports as unreliable and merges accounts into a larger evidence base', () => {
    const trades = demo(scenario.current);
    const small = buildRealValidationReport(trades, DEFAULT_COMMITMENTS, {
      minTradesForStats: 150,
    });
    expect(small.totals.reliable).toBe(false);
    const merged = mergeRealValidationReports([small, small], { minTradesForStats: 10 });
    expect(merged.dataSource.accountCount).toBe(2);
    expect(merged.totals.trades).toBe(trades.length * 2);
    expect(merged.totals.alerts).toBe(small.totals.alerts * 2);
    expect(merged.limitations.join(' ')).toContain('2 Demo account exports');
  });

  it('uses re-armed crossings consistent with the engine alert semantics', () => {
    const trades = demo([...scenario.history, ...scenario.current]);
    const report = buildRealValidationReport(trades, DEFAULT_COMMITMENTS, {
      minTradesForStats: 10,
    });
    const rapid = report.perRule.find((r) => r.ruleId === 'rapid_re_entry')!;
    expect(rapid.alerts).toBeGreaterThanOrEqual(1);
    // the report uses the same engine/rule versions as the app
    const analysis = analyze({
      trades,
      constitution: { rules: buildRules(DEFAULT_COMMITMENTS) },
      sessionId: scenario.meta.currentSessionId,
      currency: 'USD',
      timezone: 'UTC',
      now: trades[trades.length - 1].openedAt,
      minSample: 20,
    });
    expect(analysis.ruleVersion).toBe('rule-1.1.0');
  });
});
