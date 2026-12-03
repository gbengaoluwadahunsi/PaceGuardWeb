import { describe, expect, it } from 'vitest';
import { DEFAULT_COMMITMENTS } from '../web/src/core/data/constitution';
import { buildReplay, buildTradesReplay, fingerprint, pauseWhatIf } from '../web/src/core/replay';
import { generate, SEED } from '../web/src/core/simulator';

// The live-session demo tells this exact story on stage; these tests keep it from drifting.
describe('live session replay', () => {
  const crossedOn = (name: 'escalation' | 'calm') => {
    const { frames } = buildReplay(name, DEFAULT_COMMITMENTS);
    const at: Record<string, number> = {};
    frames.forEach((f, i) => f.crossed.forEach((e) => (at[e.ruleId] = i + 1)));
    return { frames, at };
  };

  it('flags the loss streak three trades before the money limits break', () => {
    const { frames, at } = crossedOn('escalation');
    expect(frames).toHaveLength(21);
    expect(at.loss_streak_pause).toBe(9);
    expect(at.trade_frequency).toBe(11);
    expect(at.max_stake).toBe(12);
    expect(at.daily_loss_limit).toBe(12);
    expect(at.post_loss_stake_escalation).toBe(11);
    expect(at.rapid_re_entry).toBe(12);
    expect(at.extended_session).toBe(21);
    expect(frames[8].result.features.netProfit).toBeCloseTo(-4.32, 2);
  });

  it('crosses all seven commitments once each in the escalation session', () => {
    const { frames, watched } = buildReplay('escalation', DEFAULT_COMMITMENTS);
    const crossed = frames.flatMap((f) => f.crossed.map((e) => e.ruleId));
    expect(watched).toHaveLength(7);
    expect(new Set(crossed).size).toBe(crossed.length);
    expect(crossed.sort()).toEqual([...watched].sort());
  });

  it('stays quiet on the calm session', () => {
    const { frames } = crossedOn('calm');
    expect(frames.every((f) => f.crossed.length === 0)).toBe(true);
  });

  it('honours a different Constitution', () => {
    const { frames } = buildReplay('escalation', { ...DEFAULT_COMMITMENTS, maxStake: 5 });
    expect(frames.some((f) => f.crossed.some((e) => e.ruleId === 'max_stake'))).toBe(false);
  });

  it('produces the same fingerprint on every run', () => {
    const a = buildReplay('escalation', DEFAULT_COMMITMENTS).frames.at(-1)!;
    const b = buildReplay('escalation', DEFAULT_COMMITMENTS).frames.at(-1)!;
    expect(fingerprint(a.result)).toBe(fingerprint(b.result));
  });

  it('replays synced Deriv Demo trades through the same engine path', () => {
    const sc = generate('escalation', { seed: SEED, baseTime: Date.parse('2026-12-18T09:00:00.000Z') });
    // shape the trades like a synced Deriv Demo account: real source, Deriv session ids
    const asDeriv = (t: (typeof sc.history)[number], session: string) => ({
      ...t,
      source: 'deriv' as typeof t.source,
      simulated: false,
      sessionId: `deriv-VRTC123-${session}`,
    });
    const trades = [
      ...sc.history.map((t) => asDeriv(t, 's1')),
      ...sc.current.map((t) => asDeriv(t, 's2')),
    ];
    const real = buildTradesReplay(trades, 'deriv-VRTC123-s2', DEFAULT_COMMITMENTS, 'USD');
    const sim = buildReplay('escalation', DEFAULT_COMMITMENTS);
    expect(real.history).toHaveLength(26);
    expect(real.frames.map((f) => f.crossed.map((e) => e.ruleId))).toEqual(
      sim.frames.map((f) => f.crossed.map((e) => e.ruleId))
    );
  });

  it('works out where the session would have ended at the first flag', () => {
    const w = pauseWhatIf(buildReplay('escalation', DEFAULT_COMMITMENTS).frames)!;
    expect(w.pauseAt).toBe(9);
    expect(w.netAtPause).toBeCloseTo(-4.32, 2);
    expect(w.finalNet).toBeCloseTo(-8.91, 2);
    expect(w.lowestAfter).toBeCloseTo(-11.04, 2);
    expect(w.tradesAfter).toBe(12);
    expect(w.changeAfter).toBeCloseTo(-4.59, 2);
    expect(w.path).toHaveLength(21);
  });

  it('has nothing to say when nothing was flagged', () => {
    expect(pauseWhatIf(buildReplay('calm', DEFAULT_COMMITMENTS).frames)).toBeNull();
  });
});
