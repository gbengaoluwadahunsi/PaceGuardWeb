import { describe, expect, it } from 'vitest';
import { DEFAULT_COMMITMENTS } from '../web/src/core/data/constitution';
import { parseMt5History } from '../web/src/core/lib/mt5';
import { buildTradesReplay } from '../web/src/core/replay';

// Text as extracted from a real Deriv MT5 demo "Trade History Report" (account 32503450).
const REPORT = `Trade History Report
Account: 32503450 (USD, Deriv-Demo, demo, Hedge)
Time Position Symbol Type Volume Price S / L T / P Time Price
2026.12.02 10:24:40 8848133381 AAVUSD buy 1 96.51 2026.12.02 10:27:11 96.41
2026.12.02 10:28:05 8848138230 AAVUSD buy 1 96.64 2026.12.02 10:30:11 96.34
2026.12.02 10:30:16 8848140062 AAVUSD buy 1 96.49 2026.12.02 10:31:05 96.27
2026.12.02 10:31:09 8848140818 AAVUSD buy 1 96.43 2026.12.02 10:32:16 96.28
2026.12.02 10:32:20 8848142484 AAVUSD buy 1 96.44 2026.12.02 10:35:45 96.29
2026.12.02 10:35:48 8848145865 AAVUSD buy 1 96.44 2026.12.02 10:37:49 96.23
Open Time Order Symbol Type Volume Price S / L T / P Time
2026.12.02 10:24:40 8848133381 AAVUSD buy 1 / 1 market 2026.12.02 10:24:40
2026.12.02 10:27:11 8848137051 AAVUSD sell 1 / 1 market 2026.12.02 10:27:11
Time Deal Symbol Type Direction Volume Price Order Commission
2026.12.02 10:24:40 8725473769 AAVUSD buy in 1 96.51 8848133381 0.00
Time Position Symbol Type Volume Price S / L T / P Market Price
2026.12.02 10:37:52 8848147949 AAVUSD buy 1 96.39 96.88`;

describe('MT5 history import', () => {
  it('reads only the closed positions from a report', () => {
    const { account, trades, computedProfit } = parseMt5History(REPORT);
    expect(account).toMatchObject({ accountId: '32503450', currency: 'USD', platform: 'mt5' });
    expect(trades.map((t) => t.profit)).toEqual([-0.1, -0.3, -0.22, -0.15, -0.15, -0.21]);
    expect(trades.every((t) => t.stake === 1 && t.outcome === 'loss')).toBe(true);
    expect(new Set(trades.map((t) => t.sessionId)).size).toBe(1);
    expect(trades[0].openedAt).toBe('2026-12-02T10:24:40Z');
    expect(computedProfit).toBe(6);
  });

  it('uses the profit column when MT5 copies it', () => {
    const copied =
      '2026.12.02 10:24:40\t8848133381\tAAVUSD\tbuy\t1\t96.51\t\t\t2026.12.02 10:27:11\t96.41\t0.00\t0.00\t-0.10';
    const { trades, computedProfit } = parseMt5History(copied);
    expect(trades).toHaveLength(1);
    expect(trades[0].profit).toBe(-0.1);
    expect(computedProfit).toBe(0);
  });

  it('flags the real MT5 demo session against the Constitution', () => {
    const { trades } = parseMt5History(REPORT);
    const { frames } = buildTradesReplay(trades, trades[0].sessionId, DEFAULT_COMMITMENTS, 'USD', 'lots');
    const at: Record<string, number> = {};
    frames.forEach((f, i) => f.crossed.forEach((e) => (at[e.ruleId] = i + 1)));
    expect(at.rapid_re_entry).toBe(2); // opened 54s after a loss closed (limit 60s)
    expect(at.loss_streak_pause).toBe(3);
    expect(at.max_stake).toBeUndefined(); // 1 lot is within a 2-lot maximum
    const stakeEvidence = frames.at(-1)!.result.evaluations.find((e) => e.ruleId === 'max_stake')!;
    expect(stakeEvidence.evidence[0].unit).toBe('lots');
  });
});
