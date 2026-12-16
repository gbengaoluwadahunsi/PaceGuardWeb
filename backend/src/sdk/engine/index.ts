import type {
  AnalyzeInput,
  AnalysisResult,
  Baseline,
  BehaviouralEvent,
  Evaluation,
  EvidenceItem,
  Features,
  Rule,
  RuleConfig,
  RuleContext,
  RuleKind,
  RuleStatus,
  RuleType,
  Severity,
  Summary,
  Trade,
} from '../types';

export const ENGINE_VERSION = 'pg-engine-1.0.0';
export const FEATURE_VERSION = 'feat-1.0.0';
export const RULE_VERSION = 'rule-1.1.0';
export const DEFAULT_MIN_SAMPLE = 20;

function toNum(x: unknown, fallback = 0): number {
  const n = typeof x === 'number' ? x : parseFloat(String(x));
  return isFinite(n) ? n : fallback;
}

function round(x: number, dp = 2): number {
  const f = Math.pow(10, dp);
  return Math.round((toNum(x) + Number.EPSILON) * f) / f;
}

function sumMoney(values: number[]): number {
  const cents = values.reduce((a, v) => a + Math.round(toNum(v) * 100), 0);
  return cents / 100;
}

/** Calendar-day key (YYYY-MM-DD) for an instant, in the trader's timezone. */
export function dayKey(iso: string | null | undefined, timeZone = 'UTC'): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!isFinite(d.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function dailyTrades(
  trades: Trade[],
  now: string | null,
  timeZone: string
): { key: string | null; eligible: Trade[] } {
  const all = sortByTime(trades.filter(isEligible));
  const ref = now ?? (all.length ? all[all.length - 1].openedAt : null);
  const key = dayKey(ref, timeZone);
  if (!key) return { key: null, eligible: [] };
  return {
    key,
    eligible: all.filter((t) => dayKey(t.openedAt, timeZone) === key),
  };
}

function median(values: number[]): number | null {
  const a = values.filter((v) => isFinite(v)).slice().sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function quantile(values: number[], q: number): number | null {
  const a = values.filter((v) => isFinite(v)).slice().sort((x, y) => x - y);
  if (!a.length) return null;
  const pos = (a.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (a[base + 1] != null) return a[base] + rest * (a[base + 1] - a[base]);
  return a[base];
}

function mad(values: number[]): number | null {
  const med = median(values);
  if (med == null) return null;
  return median(values.map((v) => Math.abs(v - med)));
}

function time(t: string): number {
  return new Date(t).getTime();
}

function isEligible(t: Trade | null | undefined): boolean {
  return (
    !!t &&
    !!t.openedAt &&
    (t.outcome === 'win' || t.outcome === 'loss' || t.outcome === 'break_even')
  );
}

function sortByTime(trades: Trade[]): Trade[] {
  return trades.slice().sort((a, b) => time(a.openedAt) - time(b.openedAt));
}

function gapSeconds(a: Trade, b: Trade): number {
  return (time(b.openedAt) - time(a.openedAt)) / 1000;
}

export function fmtDur(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return s + 's';
  let m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return m + 'm' + (rem ? ' ' + rem + 's' : '');
  const h = Math.floor(m / 60);
  m = m % 60;
  return h + 'h' + (m ? ' ' + m + 'm' : '');
}

export function computeBaseline(
  historyTrades: Trade[],
  opts: { minSample?: number; now?: string | null } = {}
): Baseline {
  const minSample = opts.minSample || DEFAULT_MIN_SAMPLE;
  const eligible = sortByTime(historyTrades.filter(isEligible));
  const n = eligible.length;
  if (n < minSample) {
    return {
      status: 'insufficient_data',
      sampleCount: n,
      minSample,
      quality: 'poor',
      featureVersion: FEATURE_VERSION,
      computedAt: opts.now ?? null,
      windowStart: n ? eligible[0].openedAt : null,
      windowEnd: n ? eligible[n - 1].openedAt : null,
    };
  }
  const stakes = eligible.map((t) => toNum(t.stake));
  const intervals: number[] = [];
  for (let i = 1; i < eligible.length; i++) {
    intervals.push(gapSeconds(eligible[i - 1], eligible[i]));
  }
  const spanHours = Math.max(
    (time(eligible[n - 1].openedAt) - time(eligible[0].openedAt)) / 3600000,
    1 / 60
  );
  const wins = eligible.filter((t) => t.outcome === 'win');
  const losses = eligible.filter((t) => t.outcome === 'loss');
  const resolved = wins.length + losses.length;
  const grossWin = sumMoney(wins.map((t) => toNum(t.profit)));
  const grossLoss = sumMoney(losses.map((t) => toNum(t.profit)));
  return {
    status: 'ready',
    sampleCount: n,
    minSample,
    quality: n >= 40 ? 'good' : 'acceptable',
    featureVersion: FEATURE_VERSION,
    computedAt: opts.now ?? null,
    windowStart: eligible[0].openedAt,
    windowEnd: eligible[n - 1].openedAt,
    stakeMedian: round(median(stakes) ?? 0, 2),
    stakeMad: round(mad(stakes) ?? 0, 2),
    stakeP25: round(quantile(stakes, 0.25) ?? 0, 2),
    stakeP75: round(quantile(stakes, 0.75) ?? 0, 2),
    intervalMedianSeconds: round(median(intervals) ?? 0, 0),
    intervalMadSeconds: round(mad(intervals) ?? 0, 0),
    frequencyPerHour: round(n / spanHours, 2),
    spanHours: round(spanHours, 2),
    winRate: resolved ? round(wins.length / resolved, 2) : null,
    avgWin: wins.length ? round(grossWin / wins.length, 2) : null,
    avgLoss: losses.length ? round(grossLoss / losses.length, 2) : null,
    profitFactor:
      grossLoss < 0 ? round(grossWin / Math.abs(grossLoss), 2) : null,
  };
}

export function computeFeatures(
  sessionTrades: Trade[],
  baseline: Baseline | null,
  daily: { netProfit: number; count: number } = { netProfit: 0, count: 0 }
): Features {
  const eligible = sortByTime(sessionTrades.filter(isEligible));
  const all = sortByTime(sessionTrades);
  const stakes = eligible.map((t) => toNum(t.stake));
  const intervals: number[] = [];
  for (let i = 1; i < eligible.length; i++) {
    intervals.push(gapSeconds(eligible[i - 1], eligible[i]));
  }

  const lastAt = all.length ? time(all[all.length - 1].openedAt) : 0;
  const lastHour = eligible.filter(
    (t) =>
      lastAt &&
      lastAt - time(t.openedAt) <= 3600000 &&
      lastAt - time(t.openedAt) >= 0
  );

  const sessionStart = all.length ? time(all[0].openedAt) : 0;
  const sessionEnd = lastAt || sessionStart;
  const sessionDurationMinutes = sessionStart
    ? (sessionEnd - sessionStart) / 60000
    : 0;

  let lossStreak = 0;
  for (let j = eligible.length - 1; j >= 0; j--) {
    if (eligible[j].outcome === 'loss') lossStreak++;
    else break;
  }

  let maxLossStreak = 0;
  let runningLoss = 0;
  for (let m = 0; m < eligible.length; m++) {
    if (eligible[m].outcome === 'loss') {
      runningLoss++;
      if (runningLoss > maxLossStreak) maxLossStreak = runningLoss;
    } else {
      runningLoss = 0;
    }
  }

  let winStreak = 0;
  for (let j = eligible.length - 1; j >= 0; j--) {
    if (eligible[j].outcome === 'win') winStreak++;
    else break;
  }

  let maxWinStreak = 0;
  let runningWin = 0;
  for (let m = 0; m < eligible.length; m++) {
    if (eligible[m].outcome === 'win') {
      runningWin++;
      if (runningWin > maxWinStreak) maxWinStreak = runningWin;
    } else {
      runningWin = 0;
    }
  }

  const winCount = eligible.filter((t) => t.outcome === 'win').length;
  const lossCount = eligible.filter((t) => t.outcome === 'loss').length;
  const resolvedCount = winCount + lossCount;
  const winRate = resolvedCount
    ? round(winCount / resolvedCount, 2)
    : null;
  const winProfit = sumMoney(
    eligible.filter((t) => t.outcome === 'win').map((t) => toNum(t.profit))
  );
  const lossProfit = sumMoney(
    eligible.filter((t) => t.outcome === 'loss').map((t) => toNum(t.profit))
  );
  const avgWin = winCount ? round(winProfit / winCount, 2) : null;
  const avgLoss = lossCount ? round(lossProfit / lossCount, 2) : null;
  const profitFactor =
    lossProfit < 0 ? round(winProfit / Math.abs(lossProfit), 2) : null;

  const refStake =
    baseline && baseline.status === 'ready'
      ? baseline.stakeMedian ?? null
      : median(stakes);

  // most recent loss that has a trade after it, so the re-entry can be measured
  // (a loss on the latest trade has no re-entry yet)
  let lastLossIdx = -1;
  for (let k = eligible.length - 2; k >= 0; k--) {
    if (eligible[k].outcome === 'loss') {
      lastLossIdx = k;
      break;
    }
  }

  let postLoss: Features['postLoss'] = null;
  if (lastLossIdx > -1) {
    const lossTrade = eligible[lastLossIdx];
    const nextTrade = eligible[lastLossIdx + 1] || null;
    postLoss = {
      lossAt: lossTrade.openedAt,
      lossStake: round(toNum(lossTrade.stake), 2),
      nextTradeAt: nextTrade ? nextTrade.openedAt : null,
      nextStake: nextTrade ? round(toNum(nextTrade.stake), 2) : null,
      reentrySeconds: nextTrade
        ? round(
            (time(nextTrade.openedAt) -
              time(lossTrade.closedAt || lossTrade.openedAt)) /
              1000,
            0
          )
        : null,
      stakeRatio:
        nextTrade && refStake
          ? round(toNum(nextTrade.stake) / refStake, 2)
          : null,
    };
  }

  let lastWinIdx = -1;
  for (let k = eligible.length - 2; k >= 0; k--) {
    if (eligible[k].outcome === 'win') {
      lastWinIdx = k;
      break;
    }
  }

  let postWin: Features['postWin'] = null;
  if (lastWinIdx > -1) {
    const winTrade = eligible[lastWinIdx];
    const nextTrade = eligible[lastWinIdx + 1] || null;
    postWin = {
      winAt: winTrade.openedAt,
      winStake: round(toNum(winTrade.stake), 2),
      nextTradeAt: nextTrade ? nextTrade.openedAt : null,
      nextStake: nextTrade ? round(toNum(nextTrade.stake), 2) : null,
      reentrySeconds: nextTrade
        ? round(
            (time(nextTrade.openedAt) -
              time(winTrade.closedAt || winTrade.openedAt)) /
              1000,
            0
          )
        : null,
      stakeRatio:
        nextTrade && refStake
          ? round(toNum(nextTrade.stake) / refStake, 2)
          : null,
    };
  }

  const stakeMedian = median(stakes) ?? 0;
  const stakeMad = mad(stakes) ?? 0;
  const netProfit = sumMoney(eligible.map((t) => toNum(t.profit)));

  return {
    eligibleCount: eligible.length,
    totalCount: all.length,
    windowStart: eligible.length ? eligible[0].openedAt : null,
    windowEnd: eligible.length ? eligible[eligible.length - 1].openedAt : null,
    tradesLastHour: lastHour.length,
    sessionDurationMinutes: round(sessionDurationMinutes, 0),
    intervalMedianSeconds: round(median(intervals) ?? 0, 0),
    intervalP25Seconds: round(quantile(intervals, 0.25) ?? 0, 0),
    intervalP75Seconds: round(quantile(intervals, 0.75) ?? 0, 0),
    stakeMedian: round(stakeMedian, 2),
    stakeMad: round(stakeMad, 2),
    stakeMax: stakes.length ? round(Math.max(...stakes), 2) : 0,
    stakeVariability: stakeMedian ? round(stakeMad / stakeMedian, 2) : 0,
    netProfit,
    dailyNetProfit: round(daily.netProfit, 2),
    dailyEligibleCount: daily.count,
    lossStreak,
    maxLossStreak,
    winStreak,
    maxWinStreak,
    winCount,
    lossCount,
    winRate,
    avgWin,
    avgLoss,
    profitFactor,
    postLoss,
    postWin,
    featureVersion: FEATURE_VERSION,
  };
}

function confidenceFromSample(n: number, minSample: number): 'low' | 'moderate' | 'high' {
  if (!n) return 'low';
  if (n >= (minSample || DEFAULT_MIN_SAMPLE) * 2) return 'high';
  if (n >= (minSample || DEFAULT_MIN_SAMPLE)) return 'moderate';
  return 'low';
}

function qualityFromSample(n: number, minSample: number): 'poor' | 'acceptable' | 'good' {
  if (!n) return 'poor';
  if (n >= (minSample || DEFAULT_MIN_SAMPLE) * 2) return 'good';
  if (n >= (minSample || DEFAULT_MIN_SAMPLE)) return 'acceptable';
  return 'poor';
}

function ev(
  metric: string,
  observedValue: number | string | null,
  comparisonValue: number | string | null,
  unit: string,
  explanation: string,
  extra?: Partial<EvidenceItem>
): EvidenceItem {
  return {
    metric,
    observedValue,
    comparisonValue,
    unit: unit || '',
    explanation,
    ...(extra ?? {}),
  };
}

function baseEval(
  ruleId: RuleType,
  status: RuleStatus,
  extra?: Partial<Evaluation>
): Evaluation {
  return {
    ruleId,
    ruleVersion: RULE_VERSION,
    engineVersion: ENGINE_VERSION,
    status,
    triggered: false,
    severity: 'info',
    confidence: 'not_assessed',
    dataQuality: 'poor',
    evidence: [],
    ...(extra ?? {}),
  };
}

function ruleMaxStake(ctx: RuleContext, cfg: RuleConfig): Evaluation {
  const id: RuleType = 'max_stake';
  const limit = toNum(cfg.maxStake, 0);
  const trades = ctx.sessionEligible;
  const isLots = ctx.stakeUnit === 'lots';
  const title = isLots ? 'Maximum position size' : 'Maximum stake';
  if (!limit || !trades.length) {
    return baseEval(id, trades.length ? 'not_applicable' : 'insufficient_data', {
      title,
      confidence: 'low',
    });
  }
  const over = trades.filter((t) => toNum(t.stake) > limit);
  const observedMax = Math.max(...trades.map((t) => toNum(t.stake)));
  const triggered = over.length > 0;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: triggered ? 'elevated' : 'info',
    confidence: 'high',
    dataQuality: 'good',
    title,
    interventionLevel: triggered ? 'awareness' : null,
    message: triggered
      ? isLots
        ? 'A position size in this session exceeded the maximum volume you set in your Constitution.'
        : 'A stake in this session exceeded the maximum you set in your Constitution.'
      : isLots
        ? 'Position sizes stayed within your maximum volume.'
        : 'Stakes stayed within your maximum.',
    reflection: triggered
      ? isLots
        ? 'What led to the larger position, and would you choose it again?'
        : 'What led to the larger stake, and would you choose it again?'
      : null,
    evidence: [
      ev(
        isLots ? 'Largest position this session' : 'Largest stake this session',
        round(observedMax, 2),
        limit,
        ctx.stakeUnit,
        isLots
          ? 'Compared with your active maximum volume commitment (measured in lots).'
          : 'Compared with your active maximum stake commitment.'
      ),
      ev(
        isLots ? 'Positions above the limit' : 'Trades above the limit',
        over.length,
        0,
        isLots ? 'positions' : 'trades',
        'Count of trades whose stake exceeded the maximum.'
      ),
    ],
    relatedTradeIds: over.map((t) => t.id),
  });
}

function ruleDailyLoss(ctx: RuleContext, cfg: RuleConfig): Evaluation {
  const id: RuleType = 'daily_loss_limit';
  const limit = toNum(cfg.dailyLossLimit, 0);
  const net = ctx.features.dailyNetProfit;
  const daily = ctx.dailyEligible;
  if (!limit) {
    return baseEval(id, 'not_applicable', {
      title: 'Daily loss limit',
      confidence: 'low',
    });
  }
  if (!daily.length) {
    return baseEval(id, 'insufficient_data', {
      title: 'Daily loss limit',
      confidence: 'low',
      dataQuality: 'poor',
    });
  }
  const triggered = net <= -limit;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: triggered ? 'critical' : 'info',
    confidence: 'high',
    dataQuality: 'good',
    title: 'Daily loss limit',
    interventionLevel: triggered ? 'regulation' : null,
    message: triggered
      ? 'Your net result today has reached the loss limit you set.'
      : 'Your net result today is within the loss limit you set.',
    reflection: triggered
      ? 'Would pausing now help you review your commitments before the next decision?'
      : null,
    evidence: [
      ev(
        'Net result today',
        round(net, 2),
        round(-limit, 2),
        ctx.currency,
        `Sum of eligible trade profits on today's calendar day (${ctx.timezone}).`
      ),
      ev(
        'Configured daily loss limit',
        round(limit, 2),
        null,
        ctx.currency,
        'The daily loss limit in your active Constitution.'
      ),
      ev(
        'Trades counted today',
        daily.length,
        null,
        'trades',
        'Eligible trades on the same calendar day, across all sessions.'
      ),
    ],
    relatedTradeIds: daily.slice(-3).map((t) => t.id),
  });
}

function ruleFrequency(ctx: RuleContext, cfg: RuleConfig): Evaluation {
  const id: RuleType = 'trade_frequency';
  const threshold = toNum(cfg.maxTradesPerHour, 0);
  const count = ctx.features.tradesLastHour;
  const baselineRate =
    ctx.baseline.status === 'ready'
      ? ctx.baseline.frequencyPerHour ?? null
      : null;
  if (!threshold && baselineRate == null) {
    return baseEval(id, 'insufficient_data', {
      title: 'Trade frequency',
      confidence: 'low',
    });
  }
  const triggered = threshold ? count > threshold : false;
  const confidence =
    baselineRate != null
      ? confidenceFromSample(ctx.baseline.sampleCount, ctx.minSample)
      : 'moderate';
  const evidence: EvidenceItem[] = [
    ev(
      'Trades in the last hour',
      count,
      threshold || null,
      'trades',
      'Count of eligible trades in the rolling 60-minute window.'
    ),
  ];
  if (baselineRate != null) {
    evidence.push(
      ev(
        'Your baseline pace',
        baselineRate,
        null,
        'trades/hour',
        'Median session pace across your history.',
        { sampleCount: ctx.baseline.sampleCount }
      )
    );
  }
  return baseEval(id, 'evaluated', {
    triggered,
    severity: triggered ? 'attention' : 'info',
    confidence,
    dataQuality:
      baselineRate != null
        ? qualityFromSample(ctx.baseline.sampleCount, ctx.minSample)
        : 'acceptable',
    title: 'Trade frequency',
    interventionLevel: triggered ? 'reflection' : null,
    message: triggered
      ? 'Your trading frequency in the last hour is higher than the pace you set.'
      : 'Your trading frequency is within the pace you set.',
    reflection: triggered
      ? 'Was this pace intentional, or did something change during the session?'
      : null,
    evidence,
    relatedTradeIds: ctx.sessionEligible
      .slice(-Math.min(count, 5))
      .map((t) => t.id),
  });
}

function ruleLossStreak(ctx: RuleContext, cfg: RuleConfig): Evaluation {
  const id: RuleType = 'loss_streak_pause';
  const threshold = toNum(cfg.lossStreak, 0);
  const streak = ctx.features.maxLossStreak ?? ctx.features.lossStreak;
  if (!threshold) {
    return baseEval(id, 'not_applicable', {
      title: 'Loss-streak pause',
      confidence: 'low',
    });
  }
  const triggered = streak >= threshold;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: triggered ? 'attention' : 'info',
    confidence: 'high',
    dataQuality: 'good',
    title: 'Loss-streak pause',
    interventionLevel: triggered ? 'regulation' : null,
    message: triggered
      ? 'Consecutive losses this session reached the point where you planned to pause.'
      : 'Your loss streak stayed below your pause threshold this session.',
    reflection: triggered
      ? 'You planned to pause at this point. Would a short break help you reset?'
      : null,
    evidence: [
      ev(
        'Longest loss streak this session',
        streak,
        threshold,
        'losses',
        'The longest run of consecutive eligible losses in this session.'
      ),
      ev(
        'Your pause threshold',
        threshold,
        null,
        'losses',
        'The loss streak at which you chose to pause.'
      ),
    ],
    relatedTradeIds: ctx.sessionEligible
      .slice(-Math.min(streak, 5))
      .map((t) => t.id),
  });
}

function rulePostLossStake(ctx: RuleContext, cfg: RuleConfig): Evaluation {
  const id: RuleType = 'post_loss_stake_escalation';
  const ratioLimit = toNum(cfg.stakeRatio, 1.5);
  const pl = ctx.features.postLoss;
  if (!pl || pl.stakeRatio == null) {
    return baseEval(id, 'insufficient_data', {
      title: 'Post-loss stake escalation',
      confidence: 'low',
    });
  }
  const ready = ctx.baseline.status === 'ready';
  if (!ready) {
    return baseEval(id, 'insufficient_data', {
      title: 'Post-loss stake escalation',
      confidence: 'low',
      dataQuality: 'poor',
      evidence: [
        ev(
          'Baseline',
          'building',
          ctx.minSample,
          'trades',
          'Not enough history yet to compare a post-loss stake with your normal stake.'
        ),
      ],
    });
  }
  const triggered = pl.stakeRatio >= ratioLimit;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: triggered ? 'elevated' : 'info',
    confidence: confidenceFromSample(ctx.baseline.sampleCount, ctx.minSample),
    dataQuality: qualityFromSample(ctx.baseline.sampleCount, ctx.minSample),
    title: 'Post-loss stake escalation',
    interventionLevel: triggered ? 'reflection' : null,
    message: triggered
      ? 'The stake on your next trade after a loss was higher than your usual stake.'
      : 'The stake after your most recent loss was in line with your usual stake.',
    reflection: triggered ? 'What led to changing your stake after that loss?' : null,
    evidence: [
      ev(
        'Stake after last loss',
        pl.nextStake,
        pl.lossStake,
        ctx.stakeUnit,
        'Stake on the trade that followed the most recent loss.'
      ),
      ev(
        'Relative to your baseline stake',
        pl.stakeRatio,
        ratioLimit,
        'x',
        'Next stake divided by your median baseline stake.',
        { sampleCount: ctx.baseline.sampleCount }
      ),
      ev(
        'Baseline median stake',
        ctx.baseline.stakeMedian ?? null,
        null,
        ctx.stakeUnit,
        'Median stake across your eligible history.'
      ),
    ],
    relatedTradeIds: ctx.sessionEligible
      .filter((t) => t.outcome === 'loss' || t.openedAt === pl.nextTradeAt)
      .map((t) => t.id)
      .slice(-3),
  });
}

function ruleRapidReentry(ctx: RuleContext, cfg: RuleConfig): Evaluation {
  const id: RuleType = 'rapid_re_entry';
  const minSeconds = toNum(cfg.minReentrySeconds, 0);
  const pl = ctx.features.postLoss;
  if (!pl || pl.reentrySeconds == null) {
    return baseEval(id, 'insufficient_data', {
      title: 'Rapid re-entry',
      confidence: 'low',
    });
  }
  if (!minSeconds) {
    return baseEval(id, 'not_applicable', {
      title: 'Rapid re-entry',
      confidence: 'low',
    });
  }
  const triggered = pl.reentrySeconds < minSeconds;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: triggered ? 'attention' : 'info',
    confidence: 'high',
    dataQuality: 'good',
    title: 'Rapid re-entry',
    interventionLevel: triggered ? 'reflection' : null,
    message: triggered
      ? 'Your re-entry after the most recent loss was faster than the pause you set.'
      : 'Your re-entry after the most recent loss was within the pause you set.',
    reflection: triggered
      ? 'Was the quick re-entry intentional, or did it happen before you had time to think?'
      : null,
    evidence: [
      ev(
        'Time from loss to next trade',
        pl.reentrySeconds,
        minSeconds,
        'seconds',
        'Elapsed time between the loss outcome and the next eligible trade.'
      ),
      ev(
        'Your chosen minimum pause',
        minSeconds,
        null,
        'seconds',
        'The minimum re-entry interval in your active Constitution.'
      ),
    ],
    relatedTradeIds: ctx.sessionEligible.slice(-2).map((t) => t.id),
  });
}

function ruleExtendedSession(ctx: RuleContext, cfg: RuleConfig): Evaluation {
  const id: RuleType = 'extended_session';
  const maxMinutes = toNum(cfg.maxSessionMinutes, 0);
  const dur = ctx.features.sessionDurationMinutes;
  if (!maxMinutes) {
    return baseEval(id, 'not_applicable', {
      title: 'Session duration',
      confidence: 'low',
    });
  }
  const triggered = dur >= maxMinutes;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: triggered ? 'attention' : 'info',
    confidence: 'high',
    dataQuality: 'good',
    title: 'Session duration',
    interventionLevel: triggered ? 'awareness' : null,
    message: triggered
      ? 'This session is longer than the duration you planned.'
      : 'This session is within the duration you planned.',
    reflection: triggered
      ? 'Your session is longer than planned. Would a review or pause help?'
      : null,
    evidence: [
      ev(
        'Session duration',
        Math.round(dur),
        maxMinutes,
        'minutes',
        'Elapsed time from the first to the latest trade in this session.'
      ),
      ev(
        'Planned duration',
        maxMinutes,
        null,
        'minutes',
        'The session-duration intention in your active Constitution.'
      ),
    ],
    relatedTradeIds: ctx.sessionEligible.slice(-3).map((t) => t.id),
  });
}

function rulePaceTrend(ctx: RuleContext, _cfg: RuleConfig): Evaluation {
  const id: RuleType = 'pace_trend';
  const baselineRate =
    ctx.baseline.status === 'ready' ? ctx.baseline.frequencyPerHour ?? null : null;
  if (
    baselineRate == null ||
    baselineRate <= 0 ||
    ctx.features.eligibleCount < 3 ||
    ctx.features.sessionDurationMinutes < 5
  ) {
    return baseEval(id, 'insufficient_data', {
      title: 'Pace trend',
      confidence: 'low',
      dataQuality: ctx.baseline.quality,
      kind: 'trend',
    });
  }
  const hours = Math.max(ctx.features.sessionDurationMinutes / 60, 5 / 60);
  const currentPace = round(ctx.features.eligibleCount / hours, 2);
  const ratio = round(currentPace / baselineRate, 2);
  const faster = ratio >= 1.5;
  const slower = ratio <= 0.67;
  const triggered = faster || slower;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: faster ? 'attention' : 'info',
    confidence: confidenceFromSample(ctx.baseline.sampleCount, ctx.minSample),
    dataQuality: qualityFromSample(ctx.baseline.sampleCount, ctx.minSample),
    kind: 'trend',
    title: 'Pace trend',
    interventionLevel: faster ? 'reflection' : slower ? 'reinforcement' : null,
    message: faster
      ? 'Your pace is faster than your own baseline.'
      : slower
        ? 'Your pace is slower than your own baseline.'
        : 'Your pace is close to your own baseline.',
    reflection: faster
      ? 'Was the faster pace intentional, or did something change during the session?'
      : slower
        ? 'A slower pace can be deliberate. What supported it?'
        : null,
    evidence: [
      ev(
        'Current session pace',
        currentPace,
        baselineRate,
        'trades/hour',
        'Eligible trades divided by the current session duration.'
      ),
      ev(
        'Your baseline pace',
        baselineRate,
        null,
        'trades/hour',
        'Average pace across your prior eligible activity.',
        { sampleCount: ctx.baseline.sampleCount }
      ),
      ev(
        'Pace ratio',
        ratio,
        faster ? 1.5 : 0.67,
        '�',
        'Current pace divided by your baseline pace.'
      ),
    ],
    relatedTradeIds: ctx.sessionEligible.slice(-5).map((t) => t.id),
  });
}

function ruleStakeTrend(ctx: RuleContext, _cfg: RuleConfig): Evaluation {
  const id: RuleType = 'stake_trend';
  const baselineStake =
    ctx.baseline.status === 'ready' ? ctx.baseline.stakeMedian ?? null : null;
  if (
    baselineStake == null ||
    baselineStake <= 0 ||
    ctx.features.eligibleCount < 3
  ) {
    return baseEval(id, 'insufficient_data', {
      title: 'Stake trend',
      confidence: 'low',
      dataQuality: ctx.baseline.quality,
      kind: 'trend',
    });
  }
  const ratio = round(ctx.features.stakeMedian / baselineStake, 2);
  const higher = ratio >= 1.3;
  const lower = ratio <= 0.7;
  const triggered = higher || lower;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: higher ? 'attention' : 'info',
    confidence: confidenceFromSample(ctx.baseline.sampleCount, ctx.minSample),
    dataQuality: qualityFromSample(ctx.baseline.sampleCount, ctx.minSample),
    kind: 'trend',
    title: 'Stake trend',
    interventionLevel: higher ? 'reflection' : lower ? 'reinforcement' : null,
    message: higher
      ? 'Your typical stake this session is higher than your own baseline.'
      : lower
        ? 'Your typical stake this session is lower than your own baseline.'
        : 'Your typical stake this session is close to your own baseline.',
    reflection: higher
      ? 'Was the higher stake intentional, or did it happen gradually?'
      : lower
        ? 'A smaller stake can be deliberate. Notice what supported it.'
        : null,
    evidence: [
      ev(
        'Median stake this session',
        ctx.features.stakeMedian,
        baselineStake,
        ctx.stakeUnit,
        'Median stake across eligible trades in this session.'
      ),
      ev(
        'Your baseline median stake',
        baselineStake,
        null,
        ctx.stakeUnit,
        'Median stake across your prior eligible activity.',
        { sampleCount: ctx.baseline.sampleCount }
      ),
      ev(
        'Stake ratio',
        ratio,
        higher ? 1.3 : 0.7,
        '�',
        'Current median stake divided by your baseline median.'
      ),
    ],
    relatedTradeIds: ctx.sessionEligible.slice(-5).map((t) => t.id),
  });
}

function rulePostWinStake(ctx: RuleContext, cfg: RuleConfig): Evaluation {
  const id: RuleType = 'post_win_stake_escalation';
  const threshold = toNum(cfg.stakeRatio, 0);
  const pw = ctx.features.postWin;
  if (!pw || pw.nextStake == null || pw.stakeRatio == null || !threshold) {
    return baseEval(id, 'insufficient_data', {
      title: 'Stake after a win',
      confidence: 'low',
      dataQuality: 'poor',
      kind: 'trend',
    });
  }
  const triggered = pw.stakeRatio >= threshold;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: triggered ? 'attention' : 'info',
    confidence: 'moderate',
    dataQuality: 'acceptable',
    kind: 'trend',
    title: 'Stake after a win',
    interventionLevel: triggered ? 'reflection' : null,
    message: triggered
      ? 'Your stake after a win was larger than the ratio you set.'
      : 'Your stake after a win stayed within the ratio you set.',
    reflection: triggered
      ? 'Did the win change how you sized the next trade? Would you choose it again?'
      : null,
    evidence: [
      ev(
        'Stake after the most recent win',
        pw.nextStake,
        pw.winStake,
        ctx.stakeUnit,
        'Stake on the trade immediately after the winning trade.'
      ),
      ev(
        'Post-win stake ratio',
        pw.stakeRatio,
        threshold,
        '�',
        'Stake after the win divided by your baseline median stake.'
      ),
      ev(
        'Time from win to next trade',
        pw.reentrySeconds,
        null,
        'seconds',
        'Elapsed time between the win and the next eligible trade.'
      ),
    ],
    relatedTradeIds: ctx.sessionEligible.slice(-2).map((t) => t.id),
  });
}

function ruleSteadyAfterWins(ctx: RuleContext, _cfg: RuleConfig): Evaluation {
  const id: RuleType = 'steady_after_wins';
  const pw = ctx.features.postWin;
  if (ctx.features.winCount < 3 || !pw || pw.stakeRatio == null) {
    return baseEval(id, 'insufficient_data', {
      title: 'Steady after wins',
      confidence: 'low',
      dataQuality: 'poor',
      kind: 'positive',
    });
  }
  const triggered =
    pw.stakeRatio <= 1.15 && ctx.features.stakeVariability <= 0.35;
  return baseEval(id, 'evaluated', {
    triggered,
    severity: 'info',
    confidence: 'moderate',
    dataQuality: 'acceptable',
    kind: 'positive',
    title: 'Steady after wins',
    interventionLevel: triggered ? 'reinforcement' : null,
    message: triggered
      ? 'You kept your stake steady after wins. That is the consistency pattern to keep.'
      : 'Stakes after wins varied more than your usual pattern.',
    reflection: triggered
      ? 'What helped you keep the next stake steady after a win?'
      : null,
    evidence: [
      ev(
        'Wins this session',
        ctx.features.winCount,
        null,
        'wins',
        'Eligible winning trades in the current session.'
      ),
      ev(
        'Post-win stake ratio',
        pw.stakeRatio,
        1.15,
        '�',
        'Stake after the most recent win divided by your baseline median stake.'
      ),
      ev(
        'Stake variability',
        ctx.features.stakeVariability,
        0.35,
        'ratio',
        'Median absolute deviation of stake divided by median stake.'
      ),
    ],
    relatedTradeIds: ctx.sessionEligible.slice(-3).map((t) => t.id),
  });
}

type RuleFn = (ctx: RuleContext, cfg: RuleConfig) => Evaluation;

const RULES: Record<RuleType, RuleFn> = {
  max_stake: ruleMaxStake,
  daily_loss_limit: ruleDailyLoss,
  trade_frequency: ruleFrequency,
  loss_streak_pause: ruleLossStreak,
  post_loss_stake_escalation: rulePostLossStake,
  rapid_re_entry: ruleRapidReentry,
  extended_session: ruleExtendedSession,
  pace_trend: rulePaceTrend,
  stake_trend: ruleStakeTrend,
  post_win_stake_escalation: rulePostWinStake,
  steady_after_wins: ruleSteadyAfterWins,
};

const RULE_KIND: Record<RuleType, RuleKind> = {
  max_stake: 'risk',
  daily_loss_limit: 'risk',
  trade_frequency: 'risk',
  loss_streak_pause: 'risk',
  post_loss_stake_escalation: 'risk',
  rapid_re_entry: 'risk',
  extended_session: 'risk',
  pace_trend: 'trend',
  stake_trend: 'trend',
  post_win_stake_escalation: 'trend',
  steady_after_wins: 'positive',
};

export function evaluateRules(
  ctx: RuleContext,
  constitution: { rules: Rule[] } | null
): Evaluation[] {
  const rules = constitution?.rules ?? [];
  const out: Evaluation[] = [];
  for (const rule of rules) {
    if (!rule || rule.enabled === false) continue;
    const fn = RULES[rule.type];
    if (!fn) continue;
    try {
      const evaluation = fn(ctx, rule.config ?? {});
      evaluation.kind = RULE_KIND[rule.type] ?? 'risk';
      out.push(evaluation);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      out.push(
        baseEval(rule.type, 'error', {
          title: rule.type,
          confidence: 'low',
          dataQuality: 'poor',
          error: message,
        })
      );
    }
  }
  return out;
}

function severityRank(s: Severity): number {
  return ({ info: 0, attention: 1, elevated: 2, critical: 3 } as const)[s] ?? 0;
}

export function summarize(
  evaluations: Evaluation[],
  features: Features
): Summary {
  const triggered = evaluations.filter((e) => e.triggered);
  const risks = triggered.filter(
    (e) => e.kind !== 'trend' && e.kind !== 'positive'
  );
  const trends = triggered.filter((e) => e.kind === 'trend');
  const positives = triggered.filter((e) => e.kind === 'positive');
  const bySeverity = (a: Evaluation, b: Evaluation) =>
    severityRank(b.severity) - severityRank(a.severity);
  const topRisk = risks.slice().sort(bySeverity)[0] ?? null;
  const topTriggered = triggered.slice().sort(bySeverity)[0] ?? null;
  const top = topRisk ?? topTriggered;
  let state: Summary['behaviouralState'] = 'stable';
  if (topRisk) {
    state = severityRank(topRisk.severity) >= 2 ? 'elevated' : 'watch';
  }
  const evaluated = evaluations.filter(
    (e) =>
      e.status === 'evaluated' &&
      e.kind !== 'trend' &&
      e.kind !== 'positive'
  );
  const passed = evaluated.filter((e) => !e.triggered).length;
  return {
    behaviouralState: state,
    topSeverity: top ? top.severity : 'info',
    topEvaluation: top,
    triggeredCount: triggered.length,
    breachCount: risks.length,
    trendCount: trends.length,
    positiveCount: positives.length,
    evaluatedCount: evaluated.length,
    passedCount: passed,
    adherenceRate: evaluated.length ? round(passed / evaluated.length, 2) : null,
    features,
  };
}

/**
 * Anchors each currently-triggered rule to the trade that started its current
 * contiguous triggered run in the session. Alerting re-arms: a rule that clears
 * and later crosses again gets a new anchor (and therefore a new event).
 */
function breachAnchors(args: {
  trades: Trade[];
  sessionTrades: Trade[];
  triggeredRules: RuleType[];
  sessionId: string | null;
  constitution: { rules: Rule[] } | null;
  currency: string;
  stakeUnit: string;
  timezone: string;
  minSample: number;
}): Map<RuleType, Trade> {
  const anchors = new Map<RuleType, Trade>();
  const session = args.sessionTrades;
  if (!session.length) return anchors;
  const indexById = new Map<string, number>();
  const dayKeyById = new Map<string, string | null>();
  args.trades.forEach((t, i) => {
    indexById.set(t.id, i);
    dayKeyById.set(t.id, dayKey(t.openedAt, args.timezone));
  });
  const pending = new Set(args.triggeredRules);
  const last = session[session.length - 1];
  for (const rule of pending) anchors.set(rule, last);

  for (let j = session.length - 2; j >= 0 && pending.size; j--) {
    const at = session[j];
    const idx = indexById.get(at.id);
    if (idx == null) continue;
    const prefix = args.trades.slice(0, idx + 1);
    const keyNow = dayKeyById.get(at.id) ?? null;
    const sessionSlice = args.sessionId
      ? prefix.filter((t) => t.sessionId === args.sessionId)
      : prefix;
    const historySlice = args.sessionId
      ? prefix.filter((t) => t.sessionId !== args.sessionId)
      : [];
    const baseline = computeBaseline(historySlice, {
      minSample: args.minSample,
      now: at.openedAt,
    });
    const dailyEligible = prefix
      .filter((t) => isEligible(t) && dayKeyById.get(t.id) === keyNow)
      .sort((a, b) => time(a.openedAt) - time(b.openedAt));
    const features = computeFeatures(sessionSlice, baseline, {
      netProfit: sumMoney(dailyEligible.map((t) => toNum(t.profit))),
      count: dailyEligible.length,
    });
    const ctx: RuleContext = {
      trades: prefix,
      sessionTrades: sessionSlice,
      sessionEligible: sortByTime(sessionSlice.filter(isEligible)),
      sessionId: args.sessionId,
      features,
      baseline,
      minSample: args.minSample,
      currency: args.currency,
      stakeUnit: args.stakeUnit,
      timezone: args.timezone,
      dailyEligible,
      now: at.openedAt,
    };
    const active = new Set(
      evaluateRules(ctx, args.constitution)
        .filter((e) => e.triggered)
        .map((e) => e.ruleId)
    );
    for (const rule of [...pending]) {
      if (active.has(rule)) anchors.set(rule, at);
      else pending.delete(rule);
    }
  }
  return anchors;
}

export function analyze(input: AnalyzeInput): AnalysisResult {
  const trades = sortByTime((input.trades || []).filter(Boolean));
  const sessionId = input.sessionId || null;
  const now = input.now ?? (trades.length ? trades[trades.length - 1].openedAt : null);
  const minSample = input.minSample || DEFAULT_MIN_SAMPLE;
  const timezone = input.timezone || 'UTC';

  const sessionTrades = sessionId
    ? trades.filter((t) => t.sessionId === sessionId)
    : trades;
  const historyTrades = sessionId
    ? trades.filter((t) => t.sessionId !== sessionId)
    : [];

  const baseline = computeBaseline(historyTrades, { minSample, now });
  const daily = dailyTrades(trades, now, timezone);
  const dailyNetProfit = sumMoney(daily.eligible.map((t) => toNum(t.profit)));
  const features = computeFeatures(sessionTrades, baseline, {
    netProfit: dailyNetProfit,
    count: daily.eligible.length,
  });
  const sessionEligible = sortByTime(sessionTrades.filter(isEligible));

  const ctx: RuleContext = {
    trades,
    sessionTrades,
    sessionEligible,
    sessionId,
    features,
    baseline,
    minSample,
    currency: input.currency || 'USD',
    stakeUnit: input.stakeUnit || input.currency || 'USD',
    timezone,
    dailyEligible: daily.eligible,
    now,
  };

  const evaluations = evaluateRules(ctx, input.constitution);
  const summary = summarize(evaluations, features);

  const triggeredRules = evaluations.filter((e) => e.triggered).map((e) => e.ruleId);
  const anchors = breachAnchors({
    trades,
    sessionTrades: sortByTime(sessionTrades),
    triggeredRules,
    sessionId,
    constitution: input.constitution,
    currency: ctx.currency,
    stakeUnit: ctx.stakeUnit,
    timezone,
    minSample,
  });

  const events: BehaviouralEvent[] = evaluations
    .filter((e) => e.triggered)
    .map((e) => {
      const anchor = anchors.get(e.ruleId) ?? null;
      const last = ctx.sessionEligible.length
        ? ctx.sessionEligible[ctx.sessionEligible.length - 1].id
        : 'none';
      const anchorId = anchor ? anchor.id : last;
      return {
        id: null,
        dedupeKey: e.ruleId + ':' + (sessionId || 'session') + ':' + anchorId,
        ruleId: e.ruleId,
        eventType: e.ruleId,
        title: e.title,
        severity: e.severity,
        interventionLevel: e.interventionLevel ?? null,
        message: e.message,
        reflection: e.reflection ?? null,
        evidence: e.evidence,
        confidence: e.confidence,
        dataQuality: e.dataQuality,
        engineVersion: e.engineVersion,
        ruleVersion: e.ruleVersion,
        relatedTradeIds: e.relatedTradeIds ?? [],
        kind: e.kind ?? 'risk',
        sessionId,
        detectedAt: anchor ? anchor.openedAt : now,
      };
    });

  return {
    engineVersion: ENGINE_VERSION,
    featureVersion: FEATURE_VERSION,
    ruleVersion: RULE_VERSION,
    baseline,
    features,
    evaluations,
    events,
    summary,
    context: { sessionId, now, currency: input.currency || 'USD' },
  };
}

export const helpers = {
  median,
  quantile,
  mad,
  sumMoney,
  round,
  fmtDur,
  isEligible,
  sortByTime,
};
