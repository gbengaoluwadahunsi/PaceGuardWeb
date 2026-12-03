import { describe, expect, it } from 'vitest';
import { mergeDerivTrades } from '../web/src/core/lib/derivMerge';
import type { Trade } from '../web/src/core/types';

function trade(
  partial: Partial<Trade> & {
    id: string;
    openedAt: string;
    sessionId?: string;
  }
): Trade {
  return {
    userId: 'u',
    accountId: 'DOT1',
    source: 'deriv',
    provider: 'deriv-demo',
    providerContractId: partial.id,
    stake: 1,
    payout: 0,
    profit: -1,
    currency: 'USD',
    outcome: 'loss',
    closedAt: partial.openedAt,
    receivedAt: partial.openedAt,
    simulated: false,
    ...partial,
  } as Trade;
}

describe('mergeDerivTrades', () => {
  it('appends new closed trades to the current session', () => {
    const existing = [
      trade({
        id: 'd1',
        openedAt: '2026-12-18T09:00:00.000Z',
        sessionId: 'deriv-DOT1-s1',
      }),
    ];
    const incoming = [
      trade({
        id: 'd1',
        openedAt: '2026-12-18T09:00:00.000Z',
        sessionId: 'deriv-DOT1-s1',
      }),
      trade({
        id: 'd2',
        openedAt: '2026-12-18T09:05:00.000Z',
        sessionId: 'deriv-DOT1-s1',
      }),
    ];

    const merged = mergeDerivTrades(existing, incoming, 'DOT1');

    expect(merged.map((t) => t.id)).toEqual(['d1', 'd2']);
    expect(merged[1].sessionId).toBe('deriv-DOT1-s1');
  });

  it('opens a new session after a 30 minute gap', () => {
    const existing = [
      trade({
        id: 'd1',
        openedAt: '2026-12-18T09:00:00.000Z',
        sessionId: 'deriv-DOT1-s1',
      }),
    ];
    const incoming = [
      trade({
        id: 'd2',
        openedAt: '2026-12-18T12:00:00.000Z',
        sessionId: 'deriv-DOT1-s1',
      }),
    ];

    const merged = mergeDerivTrades(existing, incoming, 'DOT1');

    expect(merged[1].sessionId).toBe('deriv-DOT1-s2');
  });

  it('keeps existing trades untouched when the window is re-fetched', () => {
    const original = trade({
      id: 'd1',
      openedAt: '2026-12-18T09:00:00.000Z',
      sessionId: 'deriv-DOT1-s1',
      receivedAt: '2026-12-18T09:01:00.000Z',
      profit: -2,
    });
    const refetched = trade({
      id: 'd1',
      openedAt: '2026-12-18T09:00:00.000Z',
      sessionId: 'deriv-DOT1-s1',
      receivedAt: '2026-12-18T09:30:00.000Z',
      profit: -2,
    });

    const merged = mergeDerivTrades([original], [refetched], 'DOT1');

    expect(merged).toHaveLength(1);
    expect(merged[0].receivedAt).toBe('2026-12-18T09:01:00.000Z');
  });

  it('sorts out-of-order incoming trades before assigning sessions', () => {
    const existing = [
      trade({
        id: 'd1',
        openedAt: '2026-12-18T09:00:00.000Z',
        sessionId: 'deriv-DOT1-s1',
      }),
    ];
    const incoming = [
      trade({
        id: 'd3',
        openedAt: '2026-12-18T09:10:00.000Z',
        sessionId: 'deriv-DOT1-s1',
      }),
      trade({
        id: 'd2',
        openedAt: '2026-12-18T09:05:00.000Z',
        sessionId: 'deriv-DOT1-s1',
      }),
    ];

    const merged = mergeDerivTrades(existing, incoming, 'DOT1');

    expect(merged.map((t) => t.id)).toEqual(['d1', 'd2', 'd3']);
    expect(merged.every((t) => t.sessionId === 'deriv-DOT1-s1')).toBe(true);
  });
});
