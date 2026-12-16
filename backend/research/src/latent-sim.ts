import type { Commitments, Outcome, Trade } from '../../src/sdk/types';

/**
 * Latent-state trader simulator for the research benchmark. SIMULATED DATA.
 *
 * Each trade is generated while the trader is either steady or inside a
 * commitment-breach episode. Episode labels come from that hidden state, never from
 * PaceGuard's thresholds, so the benchmark does not grade the engine against itself.
 */

export const RESEARCH_SEED = 20261218;

export type EpisodeDim = 'pace' | 'stake' | 'extend';

export interface TraderParams {
  traderId: string;
  baseStake: number;
  gapMedianSec: number;
  gapSigma: number;
  winProb: number;
  payoutRatio: number;
  susceptibility: number;
  sessionsPlanned: number;
  commitments: Commitments;
}

export interface LabelledTrade {
  trade: Trade;
  traderId: string;
  sessionIdx: number;
  posInSession: number;
  inEpisode: boolean;
  episodeId: string | null;
  episodeDims: EpisodeDim[];
  intensity: number;
}

export interface Episode {
  id: string;
  traderId: string;
  sessionIdx: number;
  dims: EpisodeDim[];
  intensity: number;
  length: number;
}

export interface SyntheticTrader {
  params: TraderParams;
  trades: LabelledTrade[];
  episodes: Episode[];
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const uni = (rng: () => number, a: number, b: number) => a + (b - a) * rng();
const randInt = (rng: () => number, a: number, b: number) =>
  Math.floor(uni(rng, a, b + 1));

function normal(rng: () => number): number {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const MEAN_DURATION_SEC = 54;
const TYPICAL_SESSION_TRADES = 24;

export function sampleTrader(rng: () => number, traderId: string): TraderParams {
  const baseStake = r2(uni(rng, 0.5, 5));
  const gapMedianSec = Math.round(uni(rng, 60, 240));
  const cycleSec = gapMedianSec + MEAN_DURATION_SEC;
  const commitments: Commitments = {
    maxStake: r2(baseStake * uni(rng, 1.6, 2.6)),
    dailyLossLimit: r2(baseStake * uni(rng, 6, 12)),
    maxTradesPerHour: Math.max(3, Math.round((3600 / cycleSec) * uni(rng, 1.3, 2.0))),
    lossStreak: randInt(rng, 3, 5),
    stakeRatio: r2(uni(rng, 1.4, 2.0)),
    minReentrySeconds: Math.max(10, Math.round(gapMedianSec * uni(rng, 0.25, 0.5))),
    maxSessionMinutes: Math.round(
      ((TYPICAL_SESSION_TRADES * cycleSec) / 60) * uni(rng, 1.2, 1.6)
    ),
  };
  return {
    traderId,
    baseStake,
    gapMedianSec,
    gapSigma: uni(rng, 0.45, 0.7),
    winProb: uni(rng, 0.42, 0.52),
    payoutRatio: uni(rng, 0.82, 0.95),
    susceptibility: uni(rng, 0.3, 2.0),
    sessionsPlanned: 12,
    commitments,
  };
}

interface EpisodeState {
  id: string;
  dims: EpisodeDim[];
  intensity: number;
  remaining: number;
  length: number;
  paceFactor: number;
  stakeStep: number;
}

const H0 = 0.003;
const H1 = 0.03;
const H2 = 0.02;
const REFRACTORY_TRADES = 8;
const DAY_MS = 86400000;

export function simulateTrader(
  params: TraderParams,
  rng: () => number,
  startMs: number
): SyntheticTrader {
  const trades: LabelledTrade[] = [];
  const episodes: Episode[] = [];
  let dayStart = startMs;
  let episodeCounter = 0;

  for (let s = 0; s < params.sessionsPlanned; s++) {
    const secondToday = s > 0 && rng() < 0.3;
    if (!secondToday && s > 0) dayStart += DAY_MS;
    let cursor =
      dayStart + (secondToday ? randInt(rng, 3, 5) * 3600000 : randInt(rng, 0, 120) * 60000);
    if (trades.length) {
      const lastClose = Date.parse(trades[trades.length - 1].trade.closedAt);
      cursor = Math.max(cursor, lastClose + 3 * 3600000);
    }

    const sessionId = `${params.traderId}-s${String(s).padStart(2, '0')}`;
    let planned = randInt(rng, 12, 35);
    let pos = 0;
    let lossStreak = 0;
    let sessionNet = 0;
    let prevStake = params.baseStake;
    let prevOutcome: Outcome | null = null;
    let sinceEpisode = REFRACTORY_TRADES;
    let ep: EpisodeState | null = null;

    while (pos < planned || ep) {
      let gapSec = Math.exp(Math.log(params.gapMedianSec) + params.gapSigma * normal(rng));
      let stake = params.baseStake * Math.exp(0.25 * normal(rng));
      if (rng() < 0.03) stake *= uni(rng, 1.5, 2.5);

      if (ep) {
        if (ep.dims.includes('pace')) gapSec *= ep.paceFactor;
        if (ep.dims.includes('stake')) {
          stake =
            prevOutcome === 'loss'
              ? prevStake * (1 + ep.stakeStep)
              : Math.max(stake, prevStake * uni(rng, 0.9, 1.05));
        }
      }
      stake = r2(Math.min(Math.max(stake, 0.35), params.baseStake * 10));
      gapSec = Math.max(2, gapSec);

      if (pos > 0) cursor += gapSec * 1000;
      const opened = cursor;
      const closed = opened + randInt(rng, 18, 90) * 1000;
      cursor = closed;

      const win = rng() < params.winProb;
      const outcome: Outcome = win ? 'win' : 'loss';
      const profit = win ? r2(stake * params.payoutRatio) : -stake;
      const idx = String(trades.length + 1).padStart(4, '0');

      trades.push({
        trade: {
          id: `${params.traderId}-t${idx}`,
          userId: params.traderId,
          accountId: `sim-${params.traderId}`,
          sessionId,
          source: 'simulator',
          provider: 'research-latent-sim',
          providerContractId: `RS-${params.traderId}-${idx}`,
          stake,
          payout: win ? r2(stake + profit) : 0,
          profit,
          currency: 'USD',
          outcome,
          openedAt: new Date(opened).toISOString(),
          closedAt: new Date(closed).toISOString(),
          receivedAt: new Date(closed).toISOString(),
          simulated: true,
        },
        traderId: params.traderId,
        sessionIdx: s,
        posInSession: pos,
        inEpisode: ep !== null,
        episodeId: ep ? ep.id : null,
        episodeDims: ep ? ep.dims.slice() : [],
        intensity: ep ? ep.intensity : 0,
      });

      pos += 1;
      sessionNet = r2(sessionNet + profit);
      lossStreak = outcome === 'loss' ? lossStreak + 1 : 0;
      prevStake = stake;
      prevOutcome = outcome;

      if (ep) {
        ep.remaining -= 1;
        if (ep.remaining <= 0) {
          ep = null;
          sinceEpisode = 0;
        }
        continue;
      }
      sinceEpisode += 1;
      if (sinceEpisode < REFRACTORY_TRADES) continue;

      const hazard =
        params.susceptibility *
        (H0 + (lossStreak >= 2 ? H1 : 0) + (sessionNet < -2 * params.baseStake ? H2 : 0));
      if (rng() < hazard) {
        const dims: EpisodeDim[] = (['pace', 'stake', 'extend'] as EpisodeDim[]).filter(
          () => rng() < 0.7
        );
        if (!dims.length) dims.push((['pace', 'stake'] as EpisodeDim[])[randInt(rng, 0, 1)]);
        const intensity = uni(rng, 0.2, 1.0);
        const length = randInt(rng, 4, 12);
        if (dims.includes('extend')) planned = Math.max(planned, pos + length);
        episodeCounter += 1;
        ep = {
          id: `${params.traderId}-e${episodeCounter}`,
          dims,
          intensity,
          remaining: length,
          length,
          paceFactor: Math.exp(-intensity * uni(rng, 1.0, 2.5)),
          stakeStep: intensity * uni(rng, 0.3, 1.2),
        };
        episodes.push({
          id: ep.id,
          traderId: params.traderId,
          sessionIdx: s,
          dims,
          intensity,
          length,
        });
      }
    }
  }
  return { params, trades, episodes };
}

export const COHORT_START_MS = Date.parse('2026-01-05T08:00:00.000Z');

/** Trader `index` depends only on (seed, index), so a cohort can be built in any order or in shards. */
export function makeTrader(index: number, seed = RESEARCH_SEED): SyntheticTrader {
  const rng = mulberry32(seed + index * 7919);
  const id = `T${String(index).padStart(3, '0')}`;
  return simulateTrader(sampleTrader(rng, id), rng, COHORT_START_MS);
}

export function generateCohort(nTraders: number, seed = RESEARCH_SEED): SyntheticTrader[] {
  return Array.from({ length: nTraders }, (_, i) => makeTrader(i, seed));
}
