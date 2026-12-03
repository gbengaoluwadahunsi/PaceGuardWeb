import { analyze } from './engine';
import { buildRules } from './data/constitution';
import { generate, SEED } from './simulator';
import type { AnalysisResult, Commitments, Evaluation, RuleType, Trade } from './types';

export type ReplayScenario = 'escalation' | 'calm';
export const REPLAY_BASE_TIME = Date.parse('2026-12-18T09:00:00.000Z');

/** The seven commitments a trader writes into their Constitution (trends and positive patterns are not breaches). */
export const COMMITMENT_RULES: RuleType[] = [
  'max_stake',
  'daily_loss_limit',
  'trade_frequency',
  'loss_streak_pause',
  'post_loss_stake_escalation',
  'rapid_re_entry',
  'extended_session',
];

export interface ReplayFrame {
  trade: Trade;
  result: AnalysisResult;
  /** Constitution commitments first crossed on this trade. */
  crossed: Evaluation[];
}

/** Replays the seeded session one trade at a time through the real engine. */
export function buildReplay(name: ReplayScenario, commitments: Commitments) {
  const scenario = generate(name, { seed: SEED, baseTime: REPLAY_BASE_TIME });
  const { frames, watched } = replaySession(
    scenario.history,
    scenario.current,
    scenario.meta.currentSessionId,
    commitments,
    'USD'
  );
  return { scenario, frames, watched };
}

/**
 * Replays real synced trades (e.g. a Deriv Demo account): the latest session streams in,
 * earlier sessions form the baseline.
 */
export function buildTradesReplay(
  trades: Trade[],
  sessionId: string,
  commitments: Commitments,
  currency: string,
  stakeUnit?: string
) {
  const byTime = (a: Trade, b: Trade) =>
    new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime();
  const history = trades.filter((t) => t.sessionId !== sessionId).sort(byTime);
  const current = trades.filter((t) => t.sessionId === sessionId).sort(byTime);
  const { frames, watched } = replaySession(
    history,
    current,
    sessionId,
    commitments,
    currency,
    stakeUnit
  );
  return { history, frames, watched };
}

function replaySession(
  history: Trade[],
  current: Trade[],
  sessionId: string,
  commitments: Commitments,
  currency: string,
  stakeUnit?: string
) {
  const rules = buildRules(commitments);
  const enabled = new Set(rules.filter((r) => r.enabled).map((r) => r.type));
  const watched = COMMITMENT_RULES.filter((id) => enabled.has(id));
  const seen = new Set<RuleType>();
  const frames: ReplayFrame[] = current.map((trade, i) => {
    const result = analyze({
      trades: [...history, ...current.slice(0, i + 1)],
      constitution: { rules },
      sessionId,
      currency,
      stakeUnit,
      now: trade.openedAt,
      minSample: 20,
    });
    const crossed = result.evaluations.filter(
      (e) => e.triggered && watched.includes(e.ruleId) && !seen.has(e.ruleId)
    );
    crossed.forEach((e) => seen.add(e.ruleId));
    return { trade, result, crossed };
  });
  return { frames, watched };
}

/** Short stable hash of what the engine concluded, shown on screen as proof of determinism. */
export function fingerprint(result: AnalysisResult): string {
  const payload = JSON.stringify(
    result.evaluations.map((e) => [
      e.ruleId,
      e.triggered,
      e.evidence.map((x) => [x.metric, x.observedValue, x.comparisonValue]),
    ])
  );
  let h = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface PauseWhatIf {
  /** 1-based trade number of the first flag. */
  pauseAt: number;
  /** Session net result at the first flag. */
  netAtPause: number;
  /** Session net result after the last trade. */
  finalNet: number;
  /** Lowest session net result after the first flag. */
  lowestAfter: number;
  /** Trades that came after the first flag. */
  tradesAfter: number;
  /** finalNet - netAtPause: negative means the trades after the flag lost money overall. */
  changeAfter: number;
  /** Session net result after each trade, for charting. */
  path: number[];
}

/**
 * Arithmetic on the trades that actually happened: what the session would have
 * ended at if it had stopped at the first flag. Not a prediction.
 */
export function pauseWhatIf(frames: ReplayFrame[]): PauseWhatIf | null {
  const first = frames.findIndex((f) => f.crossed.length > 0);
  if (first < 0) return null;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const path = frames.map((f) => r2(f.result.features.netProfit));
  const netAtPause = path[first];
  const finalNet = path[path.length - 1];
  return {
    pauseAt: first + 1,
    netAtPause,
    finalNet,
    lowestAfter: Math.min(...path.slice(first)),
    tradesAfter: frames.length - first - 1,
    changeAfter: r2(finalNet - netAtPause),
    path,
  };
}
