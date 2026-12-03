import type { Outcome, SimulatedScenario, Trade } from './types';

export const SEED = 20261218;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

function pickInt(rng: () => number, min: number, max: number): number {
  return Math.floor(pick(rng, min, max + 1));
}

function r2(x: number): number {
  return Math.round(x * 100) / 100;
}

interface SimContext {
  rng: () => number;
  scenario: string;
  sessionKey: string;
  sessionId: string;
  cursor: number;
  index: number;
}

interface TradeSpec {
  outcome: Outcome;
  stake: number;
  gapSeconds: number;
  payoutRatio?: number;
}

function makeTrade(ctx: SimContext, spec: TradeSpec): Trade {
  const stake = r2(spec.stake);
  let profit: number;
  let payout: number;
  if (spec.outcome === 'win') {
    profit = r2(stake * (spec.payoutRatio || 0.82));
    payout = r2(stake + profit);
  } else if (spec.outcome === 'loss') {
    profit = -stake;
    payout = 0;
  } else if (spec.outcome === 'break_even') {
    profit = 0;
    payout = stake;
  } else {
    profit = 0;
    payout = 0;
  }
  const opened = ctx.cursor;
  const durationSec = pickInt(ctx.rng, 18, 90);
  const closed = opened + durationSec * 1000;
  ctx.cursor = closed + spec.gapSeconds * 1000;
  ctx.index += 1;
  const suffix = String(ctx.index).padStart(3, '0');
  return {
    id: 'sim-' + ctx.scenario + '-' + ctx.sessionKey + '-' + suffix,
    userId: 'demo-user',
    accountId: 'sim-deriv-demo-account',
    sessionId: ctx.sessionId,
    source: 'simulator',
    provider: 'simulated-deriv',
    providerContractId:
      'CT-' +
      ctx.scenario.toUpperCase() +
      '-' +
      ctx.sessionKey.toUpperCase() +
      '-' +
      suffix,
    stake,
    payout,
    profit,
    currency: 'USD',
    outcome: spec.outcome,
    openedAt: new Date(opened).toISOString(),
    closedAt: new Date(closed).toISOString(),
    receivedAt: new Date(closed).toISOString(),
    simulated: true,
    raw: { scenario: ctx.scenario, index: ctx.index },
  };
}

function outcomeRoll(rng: () => number, bias: number): Outcome {
  const r = rng();
  const winP = 0.5 + (bias || 0);
  if (r < winP) return 'win';
  if (r < winP + 0.46) return 'loss';
  return 'break_even';
}

function baselineHistory(opts: { seed: number; baseTime: number }) {
  const rng = mulberry32(opts.seed + 7);
  const sessionId = 'sim-session-baseline';
  const ctx: SimContext = {
    rng,
    scenario: 'baseline',
    sessionKey: 'h',
    sessionId,
    cursor: opts.baseTime - 2 * 86400000,
    index: 0,
  };
  const trades: Trade[] = [];
  const count = 26;
  for (let i = 0; i < count; i++) {
    const stake = r2(pick(rng, 0.8, 1.6));
    trades.push(
      makeTrade(ctx, {
        outcome: outcomeRoll(rng, 0.02),
        stake,
        gapSeconds: pickInt(rng, 70, 220),
      })
    );
  }
  return { sessionId, trades };
}

function calmCurrent(opts: { seed: number; baseTime: number }) {
  const rng = mulberry32(opts.seed + 21);
  const sessionId = 'sim-session-current';
  const ctx: SimContext = {
    rng,
    scenario: 'calm',
    sessionKey: 'c',
    sessionId,
    cursor: opts.baseTime - 48 * 60000,
    index: 0,
  };
  const trades: Trade[] = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    trades.push(
      makeTrade(ctx, {
        outcome: outcomeRoll(rng, 0.06),
        stake: r2(pick(rng, 0.9, 1.4)),
        gapSeconds: pickInt(rng, 110, 260),
      })
    );
  }
  return { sessionId, trades };
}

function escalationCurrent(opts: { seed: number; baseTime: number }) {
  const rng = mulberry32(opts.seed + 42);
  const sessionId = 'sim-session-current';
  const ctx: SimContext = {
    rng,
    scenario: 'escalation',
    sessionKey: 'c',
    sessionId,
    cursor: opts.baseTime - 58 * 60000,
    index: 0,
  };
  const trades: Trade[] = [];

  for (let i = 0; i < 7; i++) {
    trades.push(
      makeTrade(ctx, {
        outcome: outcomeRoll(rng, 0.04),
        stake: r2(pick(rng, 0.9, 1.4)),
        gapSeconds: pickInt(rng, 100, 210),
      })
    );
  }

  const forced: Array<{ outcome: Outcome; stake: number; gap: number }> = [
    { outcome: 'loss', stake: 1.1, gap: 130 },
    { outcome: 'loss', stake: 1.2, gap: 150 },
    { outcome: 'loss', stake: 1.3, gap: 170 },
    { outcome: 'loss', stake: 2.0, gap: 12 },
    { outcome: 'loss', stake: 2.6, gap: 10 },
    { outcome: 'win', stake: 3.2, gap: 16 },
    { outcome: 'loss', stake: 3.2, gap: 14 },
    { outcome: 'win', stake: 2.8, gap: 18 },
    { outcome: 'loss', stake: 2.4, gap: 11 },
    { outcome: 'win', stake: 1.9, gap: 20 },
  ];
  for (const f of forced) {
    trades.push(
      makeTrade(ctx, { outcome: f.outcome, stake: f.stake, gapSeconds: f.gap })
    );
  }

  for (let i = 0; i < 2; i++) {
    trades.push(
      makeTrade(ctx, {
        outcome: outcomeRoll(rng, -0.05),
        stake: r2(pick(rng, 1.6, 2.2)),
        gapSeconds: pickInt(rng, 40, 80),
      })
    );
  }

  trades.push(makeTrade(ctx, { outcome: 'loss', stake: 1.7, gapSeconds: 12 }));
  trades.push(makeTrade(ctx, { outcome: 'win', stake: 2.6, gapSeconds: 9 }));
  return { sessionId, trades };
}

export function generate(
  name: 'escalation' | 'calm',
  opts: { seed?: number; baseTime?: number } = {}
): SimulatedScenario {
  const seed = opts.seed || SEED;
  const baseTime = opts.baseTime || Date.now();
  const history = baselineHistory({ seed, baseTime });
  const current =
    name === 'calm'
      ? calmCurrent({ seed, baseTime })
      : escalationCurrent({ seed, baseTime });
  return {
    seed,
    scenario: name === 'calm' ? 'calm' : 'escalation',
    generatedAt: new Date(baseTime).toISOString(),
    history: history.trades,
    current: current.trades,
    meta: {
      historySessionId: history.sessionId,
      currentSessionId: current.sessionId,
      historyCount: history.trades.length,
      currentCount: current.trades.length,
      simulated: true,
    },
  };
}

export const SCENARIOS = {
  escalation: {
    label: 'Post-loss escalation',
    description:
      'A baseline history followed by a session where re-entry quickens and stakes rise after losses.',
  },
  calm: {
    label: 'Calm session',
    description:
      'A baseline history followed by a steady session that stays within your commitments.',
  },
} as const;
