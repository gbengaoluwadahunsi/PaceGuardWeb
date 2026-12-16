import { describe, expect, it } from 'vitest';
import { analyze } from '../src/sdk/engine';
import { buildRules, DEFAULT_COMMITMENTS } from '../src/sdk/data/constitution';
import type { Outcome, Trade } from '../src/sdk/types';

const BASE = Date.parse('2026-12-18T09:00:00.000Z');
const rules = buildRules(DEFAULT_COMMITMENTS);

function trade(
  n: number,
  openSec: number,
  closeSec: number,
  outcome: Outcome,
  profit: number
): Trade {
  const at = (sec: number) => new Date(BASE + sec * 1000).toISOString();
  return {
    id: `t${n}`,
    userId: 'u1',
    accountId: 'sim',
    sessionId: 's1',
    source: 'simulator',
    provider: 'simulator',
    providerContractId: `c${n}`,
    stake: 1,
    payout: outcome === 'win' ? 1.5 : 0,
    profit,
    currency: 'USD',
    outcome,
    openedAt: at(openSec),
    closedAt: at(closeSec),
    receivedAt: at(closeSec),
    simulated: true,
  };
}

const trades: Trade[] = [
  trade(1, 0, 30, 'win', 0.5),
  trade(2, 60, 90, 'loss', -1),
  trade(3, 100, 130, 'win', 0.5),
  trade(4, 180, 210, 'win', 0.5),
  trade(5, 240, 270, 'loss', -1),
  trade(6, 420, 450, 'win', 0.5),
  trade(7, 480, 510, 'loss', -1),
  trade(8, 520, 550, 'win', 0.5),
];

function rapidAt(count: number) {
  const slice = trades.slice(0, count);
  const result = analyze({
    trades: slice,
    constitution: { rules },
    sessionId: 's1',
    currency: 'USD',
    now: slice[slice.length - 1].openedAt,
    minSample: 20,
  });
  return result.events.filter((e) => e.ruleId === 'rapid_re_entry');
}

describe('re-armed alerting (one event per breach episode)', () => {
  it('anchors an alert to the trade that started the breach and keeps that key while it persists', () => {
    const at3 = rapidAt(3);
    const at4 = rapidAt(4);
    const at5 = rapidAt(5);
    expect(at3).toHaveLength(1);
    expect(at4).toHaveLength(1);
    expect(at5).toHaveLength(1);
    expect(at4[0].dedupeKey).toBe(at3[0].dedupeKey);
    expect(at5[0].dedupeKey).toBe(at3[0].dedupeKey);
    expect(at3[0].detectedAt).toBe(trades[2].openedAt);
  });

  it('emits no alert after the commitment is back within limits', () => {
    expect(rapidAt(6)).toHaveLength(0);
    expect(rapidAt(7)).toHaveLength(0);
  });

  it('re-arms with a new key when the commitment is crossed again later in the session', () => {
    const first = rapidAt(3)[0];
    const again = rapidAt(8);
    expect(again).toHaveLength(1);
    expect(again[0].dedupeKey).not.toBe(first.dedupeKey);
    expect(again[0].detectedAt).toBe(trades[7].openedAt);
    expect(again[0].ruleVersion).toBe('rule-1.1.0');
  });
});
