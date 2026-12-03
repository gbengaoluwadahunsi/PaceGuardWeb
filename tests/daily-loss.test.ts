import { describe, expect, it } from 'vitest';
import { analyze } from '../web/src/core/engine';
import { buildRules, DEFAULT_COMMITMENTS } from '../web/src/core/data/constitution';
import type { Trade } from '../web/src/core/types';

function trade(
  partial: Partial<Trade> & {
    id: string;
    sessionId: string;
    openedAt: string;
    profit: number;
  }
): Trade {
  const profit = partial.profit;
  return {
    userId: 'u',
    accountId: 'a',
    source: 'simulator',
    provider: 'test',
    providerContractId: partial.id,
    stake: Math.abs(profit) || 1,
    payout: Math.max(0, profit),
    currency: 'USD',
    outcome: profit > 0 ? 'win' : profit < 0 ? 'loss' : 'break_even',
    closedAt: partial.openedAt,
    receivedAt: partial.openedAt,
    simulated: true,
    ...partial,
  } as Trade;
}

describe('daily loss aggregation', () => {
  it('accumulates losses across sessions on the same calendar day', () => {
    const trades: Trade[] = [
      trade({ id: 'a1', sessionId: 's-morning', openedAt: '2026-12-18T09:00:00.000Z', profit: -7 }),
      trade({ id: 'a2', sessionId: 's-morning', openedAt: '2026-12-18T09:10:00.000Z', profit: -5 }),
      trade({ id: 'b1', sessionId: 's-afternoon', openedAt: '2026-12-18T14:00:00.000Z', profit: 3 }),
    ];
    const r = analyze({
      trades,
      constitution: { rules: buildRules(DEFAULT_COMMITMENTS) },
      sessionId: 's-afternoon',
      currency: 'USD',
      timezone: 'UTC',
      now: '2026-12-18T14:00:00.000Z',
      minSample: 20,
    });
    const ev = r.evaluations.find((e) => e.ruleId === 'daily_loss_limit')!;
    expect(r.features.netProfit).toBe(3); // current session only
    expect(r.features.dailyNetProfit).toBe(-9); // whole day
    expect(r.features.dailyEligibleCount).toBe(3);
    expect(ev.triggered).toBe(true);
    expect(ev.evidence[0].observedValue).toBe(-9);
  });

  it('groups by the profile timezone, not UTC', () => {
    // 2026-12-18 23:30 UTC is already 2026-12-19 07:30 in Kuala Lumpur.
    const trades: Trade[] = [
      trade({ id: 'x', sessionId: 's1', openedAt: '2026-12-18T23:30:00.000Z', profit: -6 }),
      trade({ id: 'y', sessionId: 's2', openedAt: '2026-12-19T01:30:00.000Z', profit: -4 }),
    ];
    const r = analyze({
      trades,
      constitution: { rules: buildRules(DEFAULT_COMMITMENTS) },
      sessionId: 's2',
      currency: 'USD',
      timezone: 'Asia/Kuala_Lumpur',
      now: '2026-12-19T01:30:00.000Z',
      minSample: 20,
    });
    expect(r.features.dailyNetProfit).toBe(-10);
    expect(r.features.dailyEligibleCount).toBe(2);
  });
});
