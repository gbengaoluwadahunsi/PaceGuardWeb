import { describe, expect, it } from 'vitest';
import { makeTrader } from '../research/src/latent-sim';
import { streamEngine } from '../research/src/engine-stream';

describe('research latent simulator (SIMULATED data)', () => {
  it('is deterministic for a seed and trader index', () => {
    const a = makeTrader(3);
    const b = makeTrader(3);
    expect(a.trades.map((l) => [l.trade.id, l.trade.stake, l.trade.openedAt, l.inEpisode])).toEqual(
      b.trades.map((l) => [l.trade.id, l.trade.stake, l.trade.openedAt, l.inEpisode])
    );
    expect(makeTrader(4).trades[0].trade.stake).not.toBe(a.trades[0].trade.stake);
  });

  it('labels every trade as simulated', () => {
    const { trades } = makeTrader(0);
    expect(trades.every((l) => l.trade.simulated && l.trade.source === 'simulator')).toBe(true);
  });

  it('keeps episode labels consistent with the episode list', () => {
    const { trades, episodes } = makeTrader(1);
    const ids = new Set(trades.filter((l) => l.inEpisode).map((l) => l.episodeId));
    expect(ids).toEqual(new Set(episodes.map((e) => e.id)));
    for (const e of episodes) {
      expect(trades.filter((l) => l.episodeId === e.id)).toHaveLength(e.length);
    }
  });

  it('streams the unmodified engine and reports each commitment once per session', () => {
    const { trades, params } = makeTrader(2);
    const slice = trades.slice(0, 60).map((l) => l.trade);
    const rows = streamEngine(slice, params.commitments);
    expect(rows).toHaveLength(slice.length);
    const perSession = new Map<string, string[]>();
    rows.forEach((r, i) => {
      const sid = slice[i].sessionId;
      const seen = perSession.get(sid) ?? [];
      for (const c of r.crossed) {
        expect(seen).not.toContain(c);
        expect(r.active).toContain(c);
      }
      perSession.set(sid, [...seen, ...r.crossed]);
    });
  });
});
