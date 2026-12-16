import { analyze } from './engine/index';
import { buildRules, CORE_COMMITMENT_TYPES } from './data/constitution';
import type {
  AnalysisResult,
  Commitments,
  EvidenceItem,
  Trade,
} from './types';

/**
 * Deterministic observational agents. Each agent is a pure function of the ordered
 * session trades and the trader's commitments: same inputs, same finding and evidence.
 * They never place, block or recommend trades, and none of them enters the risk path.
 */
export const AGENT_VERSION = 'pg-agents-1.0.0';

export type AgentId =
  | 'martingale_progression'
  | 'profit_giveback'
  | 'trade_burst'
  | 'post_breach_continuation';

export interface AgentFinding {
  agentId: AgentId;
  version: string;
  kind: 'observational';
  triggered: boolean;
  title: string;
  message: string;
  evidence: EvidenceItem[];
  relatedTradeIds: string[];
}

export interface AgentReport {
  version: string;
  findings: AgentFinding[];
}

export interface AgentConfig {
  /** Consecutive post-loss stake rises required to flag a martingale-style sequence. */
  martingaleMinRises: number;
  /** Session profit give-back allowed from the running peak before flagging. */
  givebackThreshold: number;
  /** Rolling window used for the burst check, in minutes. */
  burstWindowMinutes: number;
  /** Trades allowed inside the burst window before flagging (strictly greater trips). */
  burstMaxTrades: number;
  /** Trades after the first commitment breach required to flag continuation. */
  postBreachMinTrades: number;
}

export interface AgentInput {
  trades: Trade[];
  commitments: Commitments;
  sessionId?: string | null;
  currency?: string;
  timezone?: string;
  now?: string | null;
  minSample?: number;
  /** Optional precomputed engine result (reused by the API to avoid a second run). */
  analysis?: AnalysisResult;
}

function after(a: Trade, b: Trade): number {
  return Date.parse(a.openedAt) - Date.parse(b.openedAt);
}

function isEligible(t: Trade): boolean {
  return t.outcome === 'win' || t.outcome === 'loss' || t.outcome === 'break_even';
}

function cents(x: number): number {
  return Math.round((Number(x) || 0) * 100);
}

function money2(c: number): string {
  return (c / 100).toFixed(2);
}

function resolveConfig(commitments: Commitments, override?: Partial<AgentConfig>): AgentConfig {
  return {
    martingaleMinRises: override?.martingaleMinRises ?? 2,
    givebackThreshold: override?.givebackThreshold ?? commitments.dailyLossLimit,
    burstWindowMinutes: override?.burstWindowMinutes ?? 15,
    burstMaxTrades: override?.burstMaxTrades ?? commitments.maxTradesPerHour,
    postBreachMinTrades: override?.postBreachMinTrades ?? 1,
  };
}

function finding(
  agentId: AgentId,
  title: string,
  triggered: boolean,
  message: string,
  evidence: EvidenceItem[],
  relatedTradeIds: string[] = []
): AgentFinding {
  return {
    agentId,
    version: AGENT_VERSION,
    kind: 'observational',
    triggered,
    title,
    message,
    evidence,
    relatedTradeIds,
  };
}

function martingaleAgent(
  session: Trade[],
  config: AgentConfig,
  currency: string
): AgentFinding {
  let bestSteps = 0;
  let bestChain: Trade[] = [];
  let chain: Trade[] = [];

  for (let i = 0; i < session.length; i++) {
    const cur = session[i];
    const prev = chain[chain.length - 1];
    if (prev && prev.outcome === 'loss' && cur.outcome === 'loss' && cents(cur.stake) > cents(prev.stake)) {
      chain.push(cur);
    } else {
      chain = cur.outcome === 'loss' ? [cur] : [];
    }
    const steps = Math.max(0, chain.length - 1);
    if (steps > bestSteps) {
      bestSteps = steps;
      bestChain = chain.slice();
    }
  }

  const triggered = bestSteps >= config.martingaleMinRises;
  const first = bestChain[0];
  const last = bestChain[bestChain.length - 1];
  const evidence: EvidenceItem[] = [
    {
      metric: 'consecutive post-loss stake increases',
      observedValue: bestSteps,
      comparisonValue: config.martingaleMinRises,
      unit: 'rises',
      explanation: first && last
        ? `Stake rose from ${money2(cents(first.stake))} to ${money2(cents(last.stake))} across ${bestChain.length} consecutive losses.`
        : 'No consecutive losses with rising stake in this session.',
      sampleCount: bestChain.length,
    },
  ];
  return finding(
    'martingale_progression',
    'Martingale-style progression',
    triggered,
    triggered
      ? `Stake increased on ${bestSteps} consecutive losses (threshold ${config.martingaleMinRises}).`
      : 'No consecutive post-loss stake escalation sequence was found.',
    evidence,
    bestChain.map((t) => t.id)
  );
}

function givebackAgent(
  session: Trade[],
  config: AgentConfig,
  currency: string
): AgentFinding {
  let running = 0;
  let peak = 0;
  let peakAt = -1;
  let peakTradeId = '';
  let maxDrawdown = 0;
  let maxFrom: Trade | null = null;
  let maxTo: Trade | null = null;
  let gaveBack = false;

  for (let i = 0; i < session.length; i++) {
    const t = session[i];
    running += cents(t.profit);
    if (running > peak) {
      peak = running;
      peakAt = i;
      peakTradeId = t.id;
    } else if (peak > 0) {
      const drawdown = peak - running;
      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
        maxFrom = peakAt >= 0 ? session[peakAt] : null;
        maxTo = t;
        gaveBack = true;
      }
    }
  }

  const threshold = cents(config.givebackThreshold);
  const triggered = gaveBack && maxDrawdown > threshold;
  const evidence: EvidenceItem[] = [
    {
      metric: 'maximum give-back from session profit peak',
      observedValue: Number(money2(maxDrawdown)),
      comparisonValue: Number(money2(threshold)),
      unit: currency,
      explanation: gaveBack
        ? `Peak profit ${money2(peak)} fell by ${money2(maxDrawdown)} to ${money2(peak - maxDrawdown)}.`
        : 'The session did not give back profit from a positive peak.',
      sampleCount: session.length,
    },
  ];
  const ids: string[] = [];
  if (maxFrom) ids.push(maxFrom.id);
  if (maxTo && maxTo.id !== maxFrom?.id) ids.push(maxTo.id);
  return finding(
    'profit_giveback',
    'Profit give-back',
    triggered,
    triggered
      ? `Gave back ${money2(maxDrawdown)} ${currency} from the session profit peak (threshold ${money2(threshold)}).`
      : 'Session profit stayed within the give-back threshold.',
    evidence,
    ids
  );
}

function burstAgent(
  session: Trade[],
  config: AgentConfig,
  currency: string
): AgentFinding {
  const windowMs = config.burstWindowMinutes * 60000;
  let maxCount = 0;
  let maxSlice: Trade[] = [];
  let right = 0;

  for (let left = 0; left < session.length; left++) {
    const start = Date.parse(session[left].openedAt);
    if (right < left) right = left;
    while (right < session.length && Date.parse(session[right].openedAt) - start <= windowMs) {
      right += 1;
    }
    const count = right - left;
    if (count > maxCount) {
      maxCount = count;
      maxSlice = session.slice(left, right);
    }
  }

  const triggered = maxCount > config.burstMaxTrades;
  const evidence: EvidenceItem[] = [
    {
      metric: `trades in any rolling ${config.burstWindowMinutes}-minute window`,
      observedValue: maxCount,
      comparisonValue: config.burstMaxTrades,
      unit: 'trades',
      explanation: `Busiest ${config.burstWindowMinutes}-minute window held ${maxCount} trades vs an allowance of ${config.burstMaxTrades}.`,
      sampleCount: session.length,
    },
  ];
  return finding(
    'trade_burst',
    'Trade burst',
    triggered,
    triggered
      ? `${maxCount} trades inside ${config.burstWindowMinutes} minutes exceeded the ${config.burstMaxTrades}-trade burst threshold.`
      : `No ${config.burstWindowMinutes}-minute window exceeded ${config.burstMaxTrades} trades.`,
    evidence,
    maxSlice.map((t) => t.id)
  );
}

function postBreachAgent(
  input: AgentInput,
  session: Trade[],
  config: AgentConfig,
  currency: string
): AgentFinding {
  const analysis =
    input.analysis ??
    analyze({
      trades: input.trades,
      constitution: { rules: buildRules(input.commitments) },
      sessionId: input.sessionId ?? null,
      currency,
      timezone: input.timezone,
      now: input.now,
      minSample: input.minSample,
    });

  const coreEvents = analysis.events.filter((e) =>
    CORE_COMMITMENT_TYPES.includes(e.ruleId)
  );
  const firstTime = coreEvents
    .map((e) => (e.detectedAt ? Date.parse(e.detectedAt) : NaN))
    .filter((t) => isFinite(t))
    .sort((a, b) => a - b)[0];

  const afterTrades =
    firstTime == null
      ? []
      : session.filter((t) => Date.parse(t.openedAt) > firstTime);
  const triggered = afterTrades.length >= config.postBreachMinTrades;
  const firstRule = coreEvents
    .slice()
    .sort(
      (a, b) =>
        (a.detectedAt ? Date.parse(a.detectedAt) : Infinity) -
        (b.detectedAt ? Date.parse(b.detectedAt) : Infinity)
    )[0]?.ruleId;

  const evidence: EvidenceItem[] = [
    {
      metric: 'trades after first commitment breach',
      observedValue: afterTrades.length,
      comparisonValue: config.postBreachMinTrades,
      unit: 'trades',
      explanation:
        firstRule && firstTime != null
          ? `First commitment crossed (${firstRule}); ${afterTrades.length} later trade(s) followed.`
          : 'No commitment was crossed in this session.',
      sampleCount: session.length,
    },
  ];
  return finding(
    'post_breach_continuation',
    'Post-breach continuation',
    triggered,
    triggered
      ? `Trading continued for ${afterTrades.length} trade(s) after the first commitment was crossed.`
      : 'No trades followed a commitment breach.',
    evidence,
    afterTrades.map((t) => t.id)
  );
}

export function runDeterministicAgents(
  input: AgentInput,
  override?: Partial<AgentConfig>
): AgentReport {
  const currency = input.currency || 'USD';
  const sessionId = input.sessionId ?? null;
  const session = input.trades
    .filter((t) => (sessionId ? t.sessionId === sessionId : true))
    .filter(isEligible)
    .slice()
    .sort(after);

  const config = resolveConfig(input.commitments, override);
  return {
    version: AGENT_VERSION,
    findings: [
      martingaleAgent(session, config, currency),
      givebackAgent(session, config, currency),
      burstAgent(session, config, currency),
      postBreachAgent(input, session, config, currency),
    ],
  };
}
