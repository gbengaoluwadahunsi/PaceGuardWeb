import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_COMMITMENTS } from '../../src/sdk/data/constitution';
import type { AppState, Commitments, Trade } from '../../src/sdk/types';
import { CORE_COMMITMENT_TYPES, streamEngine } from './engine-stream';
import {
  buildRealValidationReport,
  mergeRealValidationReports,
  renderRealValidationMarkdown,
} from './realReport';

/**
 * Builds the real-Deriv-Demo validation report from exported app state.
 *
 * Input:  research/data/real/*.json — the app's saved paceguard state (not the audit
 *         report). In the running app, open the browser console and run
 *         `copy(localStorage.getItem('paceguard:v1'))`, then save that JSON into a file
 *         in that folder (for example paceguard-state.json). It holds no API token.
 *         Multiple Demo account exports can be dropped in; each becomes one account in
 *         the evidence base. Files whose Deriv connection is real-money are rejected.
 * Output: research/data/real/trades.csv, report.json and report.md.
 * All of research/data/ is git-ignored. Only Demo (virtual), non-simulated trades are used.
 */

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'data', 'real');
const MIN_FOR_ANALYSIS = 150;

function stateFiles(): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .filter((name) => !name.startsWith('report') && !name.includes('audit-report'))
    .sort();
}

const files = stateFiles();
if (!files.length) {
  console.error(
    `No export found in ${dir}. Save a Demo account's paceguard state JSON there.`
  );
  process.exit(1);
}

interface LoadedAccount {
  accountKey: string;
  state: AppState;
  commitments: Commitments;
  trades: Trade[];
}

const accounts: LoadedAccount[] = [];
files.forEach((name, index) => {
  const state = JSON.parse(readFileSync(join(dir, name), 'utf8')) as AppState;
  if (!Array.isArray(state.trades)) {
    console.warn(`Skipping ${name}: not a PaceGuard state export.`);
    return;
  }
  if (state.deriv && state.deriv.isVirtual === false) {
    console.error(`${name} is from a real-money account. PaceGuard only analyses Demo data.`);
    process.exit(1);
  }
  const active = state.constitutions?.find((c) => c.id === state.activeConstitutionId);
  const commitments = active?.commitments ?? DEFAULT_COMMITMENTS;
  const accountKey = state.deriv?.accountId || `export-${index + 1}`;
  const trades = (state.trades ?? [])
    .filter((t) => !t.simulated && t.source !== 'simulator')
    .map((t) => ({
      ...t,
      sessionId: files.length > 1 ? `${accountKey}::${t.sessionId}` : t.sessionId,
    }));
  if (!trades.length) {
    console.warn(`Skipping ${name}: no real (non-simulated) Demo trades.`);
    return;
  }
  accounts.push({ accountKey, state, commitments, trades });
});

if (!accounts.length) {
  console.error('No Demo (non-simulated) trades found in the exports.');
  process.exit(1);
}

const reports = accounts.map((account) =>
  buildRealValidationReport(account.trades, account.commitments, {
    accountCount: 1,
    currency: account.trades[0].currency,
    timezone: account.state.profile?.timezone || 'UTC',
    minTradesForStats: MIN_FOR_ANALYSIS,
  })
);
const report =
  reports.length === 1
    ? reports[0]
    : mergeRealValidationReports(reports, { minTradesForStats: MIN_FOR_ANALYSIS });

const allTrades = accounts.flatMap((a) => a.trades);
const timezone = accounts[0].state.profile?.timezone || 'UTC';
const stream = new Map(
  streamEngine(allTrades, accounts[0].commitments, {
    currency: allTrades[0].currency,
    timezone,
  }).map((s) => [s.tradeId, s])
);
const sessionIdx = new Map<string, number>();
const pos = new Map<string, number>();
const rows = [
  [
    'trader_id', 'session_idx', 'pos', 'trade_id', 'opened_ms', 'closed_ms', 'stake', 'profit',
    'outcome', 'simulated',
    ...CORE_COMMITMENT_TYPES.map((r) => `cross_${r}`),
    ...CORE_COMMITMENT_TYPES.map((r) => `active_${r}`),
  ].join(','),
];
allTrades.forEach((t, i) => {
  if (!sessionIdx.has(t.sessionId)) sessionIdx.set(t.sessionId, sessionIdx.size);
  const p = pos.get(t.sessionId) ?? 0;
  pos.set(t.sessionId, p + 1);
  const s = stream.get(t.id)!;
  rows.push(
    [
      'REAL', sessionIdx.get(t.sessionId), p, `real-${i + 1}`, Date.parse(t.openedAt),
      Date.parse(t.closedAt), t.stake, t.profit, t.outcome, 0,
      ...CORE_COMMITMENT_TYPES.map((r) => (s.crossed.includes(r) ? 1 : 0)),
      ...CORE_COMMITMENT_TYPES.map((r) => (s.active.includes(r) ? 1 : 0)),
    ].join(',')
  );
});
writeFileSync(join(dir, 'trades.csv'), rows.join('\n') + '\n');
writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
writeFileSync(join(dir, 'report.md'), renderRealValidationMarkdown(report));

console.log(
  `REAL Demo export: ${report.dataSource.accountCount} account(s), ` +
    `${report.totals.trades} trades in ${report.totals.sessions} sessions, ` +
    `${report.totals.alerts} re-armed commitment alerts (${report.dataSource.engineVersion})`
);
console.log(`Report -> ${join(dir, 'report.md')}`);
if (!report.totals.reliable) {
  console.warn(
    `Note: ${report.totals.trades} trades is below the ${MIN_FOR_ANALYSIS} needed for a ` +
      'meaningful case study. The timeline will render, but do not report statistics from it.'
  );
}
