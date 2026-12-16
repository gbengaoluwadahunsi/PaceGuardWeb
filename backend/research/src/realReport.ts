import type { Commitments, RuleType, Trade } from '../../src/sdk/types';
import { CORE_COMMITMENT_TYPES, ENGINE_VERSION, streamEngine } from './engine-stream';

/**
 * Real-Deriv-Demo validation report. Input is the app's exported state or trade history
 * (Demo only; simulated trades are filtered out before this is called).
 *
 * The export has no episode labels, so this report can describe observable rule
 * crossings, not precision or recall. It is the reproducible real-data side of the
 * research evidence, and grows as more Demo accounts are exported.
 */

export const REAL_REPORT_VERSION = 'demo-validation-v1';

export interface RealRuleCount {
  ruleId: RuleType;
  alerts: number;
  sessionsFlagged: number;
}

export interface RealSessionSummary {
  sessionId: string;
  tradeCount: number;
  netProfit: number;
  alerts: number;
  flaggedRules: RuleType[];
  firstFlag: {
    tradeIndex: number;
    at: string | null;
    netAtFlag: number;
    finalNet: number;
    tradesAfter: number;
    changeAfter: number;
  } | null;
}

export interface RealValidationReport {
  reportVersion: string;
  generatedAt: string;
  dataSource: {
    label: string;
    accountCount: number;
    containsSimulated: boolean;
    labelsAvailable: boolean;
    engineVersion: string;
  };
  totals: {
    trades: number;
    sessions: number;
    alerts: number;
    flaggedSessions: number;
    reliable: boolean;
    minTradesForStats: number;
  };
  perRule: RealRuleCount[];
  sessions: RealSessionSummary[];
  limitations: string[];
}

function moneySum(values: number[]): number {
  const cents = values.reduce((a, v) => a + Math.round((Number(v) || 0) * 100), 0);
  return cents / 100;
}

export function buildRealValidationReport(
  inputTrades: Trade[],
  commitments: Commitments,
  opts: {
    accountCount?: number;
    timezone?: string;
    currency?: string;
    generatedAt?: string;
    minTradesForStats?: number;
  } = {}
): RealValidationReport {
  const minTradesForStats = opts.minTradesForStats ?? 150;
  const trades = inputTrades
    .filter((t) => !t.simulated && t.source !== 'simulator')
    .slice()
    .sort((a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt));
  const rows = streamEngine(trades, commitments, {
    currency: opts.currency ?? trades[0]?.currency ?? 'USD',
    timezone: opts.timezone ?? 'UTC',
  });
  const rowByTradeId = new Map(rows.map((r) => [r.tradeId, r]));

  const sessionsById = new Map<string, Trade[]>();
  for (const t of trades) {
    const list = sessionsById.get(t.sessionId) ?? [];
    list.push(t);
    sessionsById.set(t.sessionId, list);
  }

  const alertsByRule = new Map<RuleType, number>();
  const sessionsByRule = new Map<RuleType, Set<string>>();
  const sessionSummaries: RealSessionSummary[] = [];
  let totalAlerts = 0;

  for (const [sessionId, list] of sessionsById) {
    const prevActive = new Set<RuleType>();
    const flaggedSet = new Set<RuleType>();
    let sessionAlerts = 0;
    const crossings: { index: number; rules: RuleType[] }[] = [];
    list.forEach((trade, index) => {
      const row = rowByTradeId.get(trade.id);
      const active = new Set<RuleType>(
        (row?.active ?? []).filter((r) => CORE_COMMITMENT_TYPES.includes(r))
      );
      const crossed = [...active].filter((r) => !prevActive.has(r));
      if (crossed.length) {
        crossings.push({ index, rules: crossed });
        sessionAlerts += crossed.length;
        for (const r of crossed) {
          alertsByRule.set(r, (alertsByRule.get(r) ?? 0) + 1);
          const set = sessionsByRule.get(r) ?? new Set<string>();
          set.add(sessionId);
          sessionsByRule.set(r, set);
          flaggedSet.add(r);
        }
      }
      for (const r of [...prevActive]) {
        if (!active.has(r)) prevActive.delete(r);
      }
      for (const r of active) prevActive.add(r);
    });

    const netSeries = list.map((t) => t.profit);
    const cumulative: number[] = [];
    let running: number[] = [];
    for (const p of netSeries) {
      running.push(p);
      cumulative.push(moneySum(running));
    }
    const first = crossings[0] ?? null;
    const finalNet = cumulative.length ? cumulative[cumulative.length - 1] : 0;
    const firstFlag = first
      ? {
          tradeIndex: first.index + 1,
          at: list[first.index]?.openedAt ?? null,
          netAtFlag: cumulative[first.index],
          finalNet,
          tradesAfter: list.length - (first.index + 1),
          changeAfter: moneySum([finalNet - cumulative[first.index]]),
        }
      : null;
    sessionSummaries.push({
      sessionId,
      tradeCount: list.length,
      netProfit: finalNet,
      alerts: sessionAlerts,
      flaggedRules: [...flaggedSet].sort() as RuleType[],
      firstFlag,
    });
    totalAlerts += sessionAlerts;
  }

  const flaggedSessions = sessionSummaries.filter((s) => s.alerts > 0).length;
  const accountCount = opts.accountCount ?? 1;
  return {
    reportVersion: REAL_REPORT_VERSION,
    generatedAt: opts.generatedAt ?? new Date().toISOString(),
    dataSource: {
      label: 'DERIV DEMO DATA (NOT REAL MONEY)',
      accountCount,
      containsSimulated: false,
      labelsAvailable: false,
      engineVersion: ENGINE_VERSION,
    },
    totals: {
      trades: trades.length,
      sessions: sessionsById.size,
      alerts: totalAlerts,
      flaggedSessions,
      reliable: trades.length >= minTradesForStats,
      minTradesForStats,
    },
    perRule: CORE_COMMITMENT_TYPES.map((ruleId) => ({
      ruleId,
      alerts: alertsByRule.get(ruleId) ?? 0,
      sessionsFlagged: sessionsByRule.get(ruleId)?.size ?? 0,
    })),
    sessions: sessionSummaries.sort(
      (a, b) => (a.firstFlag?.at ? Date.parse(a.firstFlag.at) : 0) - (b.firstFlag?.at ? Date.parse(b.firstFlag.at) : 0)
    ),
    limitations: [
      'Deriv Demo data only; real-money accounts are rejected and real-money behaviour is untested by design.',
      'Demo exports have no episode labels, so precision and recall cannot be computed; this report describes observable rule crossings only.',
      `Evidence base: ${accountCount} Demo account export${accountCount === 1 ? '' : 's'}${
        accountCount === 1 ? ' (n = 1)' : ''
      }; expand by exporting more Demo accounts.`,
      `At least ${minTradesForStats} trades are required before treating these totals as a meaningful case study.`,
      'PaceGuard never places, blocks, delays or recommends trades. Simulated data is labelled separately and is not included here.',
    ],
  };
}

export function mergeRealValidationReports(
  reports: RealValidationReport[],
  opts: { generatedAt?: string; minTradesForStats?: number } = {}
): RealValidationReport {
  const minTradesForStats =
    opts.minTradesForStats ??
    reports[0]?.totals.minTradesForStats ??
    150;
  const accountCount = reports.reduce((n, r) => n + r.dataSource.accountCount, 0);
  const trades = reports.reduce((n, r) => n + r.totals.trades, 0);
  const perRule = CORE_COMMITMENT_TYPES.map((ruleId) => ({
    ruleId,
    alerts: reports.reduce(
      (n, r) => n + (r.perRule.find((x) => x.ruleId === ruleId)?.alerts ?? 0),
      0
    ),
    sessionsFlagged: reports.reduce(
      (n, r) => n + (r.perRule.find((x) => x.ruleId === ruleId)?.sessionsFlagged ?? 0),
      0
    ),
  }));
  const sessions = reports
    .flatMap((r) => r.sessions)
    .sort(
      (a, b) =>
        (a.firstFlag?.at ? Date.parse(a.firstFlag.at) : 0) -
        (b.firstFlag?.at ? Date.parse(b.firstFlag.at) : 0)
    );
  return {
    reportVersion: REAL_REPORT_VERSION,
    generatedAt: opts.generatedAt ?? new Date().toISOString(),
    dataSource: {
      label: 'DERIV DEMO DATA (NOT REAL MONEY)',
      accountCount,
      containsSimulated: false,
      labelsAvailable: false,
      engineVersion: ENGINE_VERSION,
    },
    totals: {
      trades,
      sessions: reports.reduce((n, r) => n + r.totals.sessions, 0),
      alerts: reports.reduce((n, r) => n + r.totals.alerts, 0),
      flaggedSessions: reports.reduce((n, r) => n + r.totals.flaggedSessions, 0),
      reliable: trades >= minTradesForStats,
      minTradesForStats,
    },
    perRule,
    sessions,
    limitations: [
      'Deriv Demo data only; real-money accounts are rejected and real-money behaviour is untested by design.',
      'Demo exports have no episode labels, so precision and recall cannot be computed; this report describes observable rule crossings only.',
      `Evidence base: ${accountCount} Demo account export${accountCount === 1 ? '' : 's'}${
        accountCount === 1 ? ' (n = 1)' : ''
      }; expand by exporting more Demo accounts.`,
      `At least ${minTradesForStats} trades are required before treating these totals as a meaningful case study.`,
      'PaceGuard never places, blocks, delays or recommends trades. Simulated data is labelled separately and is not included here.',
    ],
  };
}

export function renderRealValidationMarkdown(report: RealValidationReport): string {
  const pct = (n: number) => `${n}`;
  const lines = [
    '# Real-data validation report - DERIV DEMO DATA (NOT REAL MONEY)',
    '',
    `Generated ${report.generatedAt} · report ${report.reportVersion} · engine ${report.dataSource.engineVersion}`,
    '',
    `Accounts: ${report.dataSource.accountCount} · Trades: ${report.totals.trades} · Sessions: ${report.totals.sessions} · Alerts: ${report.totals.alerts}`,
    '',
    report.totals.reliable
      ? 'Sample size meets the minimum for a descriptive case study.'
      : `Sample size is below the ${report.totals.minTradesForStats}-trade minimum; do not report statistics from it.`,
    '',
    '| Commitment | Re-armed alerts | Sessions flagged |',
    '|---|---|---|',
    ...report.perRule.map((r) => `| ${r.ruleId} | ${pct(r.alerts)} | ${r.sessionsFlagged} |`),
    '',
    '## Sessions',
    '',
    '| Session | Trades | Net | Alerts | First flag | Net at flag | Final net | Trades after | Change after |',
    '|---|---|---|---|---|---|---|---|---|',
    ...report.sessions.map((s) =>
      [
        `| ${s.sessionId}`,
        s.tradeCount,
        s.netProfit.toFixed(2),
        s.alerts,
        s.firstFlag ? `trade ${s.firstFlag.tradeIndex}` : 'none',
        s.firstFlag ? s.firstFlag.netAtFlag.toFixed(2) : '-',
        s.firstFlag ? s.firstFlag.finalNet.toFixed(2) : '-',
        s.firstFlag ? s.firstFlag.tradesAfter : '-',
        s.firstFlag ? s.firstFlag.changeAfter.toFixed(2) : '-',
      ].join(' | ') + ' |'
    ),
    '',
    '## Limitations',
    '',
    ...report.limitations.map((l) => `- ${l}`),
    '',
  ];
  return lines.join('\n');
}
