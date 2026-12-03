import { describe, expect, it } from 'vitest';
import { analyze } from '../web/src/core/engine';
import { buildRules, DEFAULT_COMMITMENTS } from '../web/src/core/data/constitution';
import type { AnalysisResult, Outcome, Trade } from '../web/src/core/types';

const BASE = Date.parse('2026-12-18T08:00:00.000Z');

function trade(
  id: string,
  sessionId: string,
  outcome: Outcome,
  stake: number,
  minute: number,
  profit: number
): Trade {
  const opened = new Date(BASE + minute * 60000).toISOString();
  return {
    id,
    userId: 'u',
    accountId: 'sim-deriv-demo-account',
    sessionId,
    source: 'simulator',
    provider: 'simulated-deriv',
    providerContractId: id,
    stake,
    payout: stake + profit,
    profit,
    currency: 'USD',
    outcome,
    openedAt: opened,
    closedAt: new Date(BASE + minute * 60000 + 30000).toISOString(),
    receivedAt: opened,
    simulated: true,
  };
}

function history(): Trade[] {
  const out: Trade[] = [];
  for (let n = 0; n < 26; n++) {
    const win = n % 2 === 0;
    out.push(
      trade(
        `hist-${n}`,
        'hist',
        win ? 'win' : 'loss',
        2,
        n * 5,
        win ? 1.8 : -2
      )
    );
  }
  return out;
}

function run(current: Trade[]): AnalysisResult {
  const all = [...history(), ...current].sort(
    (a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
  );
  return analyze({
    trades: all,
    constitution: { rules: buildRules(DEFAULT_COMMITMENTS) },
    sessionId: 'current',
    currency: 'USD',
    now: current[current.length - 1].openedAt,
    minSample: 20,
  });
}

function currentSession(plan: Array<[Outcome, number]>, gapMinutes = 5): Trade[] {
  return plan.map(([outcome, stake], n) => {
    const profit =
      outcome === 'win' ? stake * 0.9 : outcome === 'loss' ? -stake : 0;
    return trade(
      `cur-${n}`,
      'current',
      outcome,
      stake,
      130 + n * gapMinutes,
      profit
    );
  });
}

describe('trend and win-pattern insights', () => {
  it('detects a higher stake trend against the baseline', () => {
    const result = run(
      currentSession([
        ['win', 3],
        ['loss', 3],
        ['win', 3],
        ['win', 3],
        ['loss', 3],
        ['win', 3],
      ])
    );
    const event = result.events.find((e) => e.ruleId === 'stake_trend');
    expect(event).toBeDefined();
    expect(event?.kind).toBe('trend');
    expect(event?.evidence.length).toBeGreaterThan(0);
  });

  it('detects a faster pace than the baseline', () => {
    const plan: Array<[Outcome, number]> = Array.from({ length: 10 }).map(
      (_, n) => [n % 2 === 0 ? 'win' : 'loss', 2]
    );
    const result = run(currentSession(plan, 2));
    const event = result.events.find((e) => e.ruleId === 'pace_trend');
    expect(event).toBeDefined();
    expect(event?.kind).toBe('trend');
  });

  it('reinforces steady stakes after wins without calling it a hot streak', () => {
    const result = run(
      currentSession([
        ['win', 2],
        ['loss', 2],
        ['win', 2],
        ['win', 2],
        ['loss', 2],
        ['win', 2],
      ])
    );
    const event = result.events.find((e) => e.ruleId === 'steady_after_wins');
    expect(event).toBeDefined();
    expect(event?.kind).toBe('positive');
    expect(event?.message).toContain('consistency');
    expect(result.summary.breachCount).toBe(0);
  });

  it('flags stake escalation after a win', () => {
    const result = run(
      currentSession([
        ['win', 2],
        ['win', 2],
        ['win', 2],
        ['win', 4],
        ['win', 4],
        ['loss', 4],
      ])
    );
    const event = result.events.find(
      (e) => e.ruleId === 'post_win_stake_escalation'
    );
    expect(event).toBeDefined();
    expect(event?.kind).toBe('trend');
  });
});
