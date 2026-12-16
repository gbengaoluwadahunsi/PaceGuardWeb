import { analyze, ENGINE_VERSION } from '../../src/sdk/engine';
import { buildRules, CORE_COMMITMENT_TYPES } from '../../src/sdk/data/constitution';
import type { Commitments, RuleType, Trade } from '../../src/sdk/types';

export { ENGINE_VERSION, CORE_COMMITMENT_TYPES };

export interface StreamRow {
  tradeId: string;
  /** Commitments first crossed in this session on this trade: the alerts the app raises. */
  crossed: RuleType[];
  /** Commitments triggered at this trade (state, including ones crossed earlier). */
  active: RuleType[];
}

const HISTORY_SESSIONS = 3;
const byTime = (a: Trade, b: Trade) => Date.parse(a.openedAt) - Date.parse(b.openedAt);

/**
 * Streams a trader's trades through the real, unmodified engine, one trade at a time,
 * the same way the app's replay does: earlier sessions form the baseline, and an alert is
 * a commitment crossed for the first time in the session.
 */
export function streamEngine(
  trades: Trade[],
  commitments: Commitments,
  opts: { currency?: string; timezone?: string } = {}
): StreamRow[] {
  const rules = buildRules(commitments);
  const sessionOrder: string[] = [];
  const bySession = new Map<string, Trade[]>();
  for (const t of trades.slice().sort(byTime)) {
    if (!bySession.has(t.sessionId)) {
      bySession.set(t.sessionId, []);
      sessionOrder.push(t.sessionId);
    }
    bySession.get(t.sessionId)!.push(t);
  }

  const rows: StreamRow[] = [];
  sessionOrder.forEach((sid, si) => {
    const history = sessionOrder
      .slice(Math.max(0, si - HISTORY_SESSIONS), si)
      .flatMap((id) => bySession.get(id)!);
    const current = bySession.get(sid)!;
    const seen = new Set<RuleType>();
    current.forEach((trade, i) => {
      const result = analyze({
        trades: [...history, ...current.slice(0, i + 1)],
        constitution: { rules },
        sessionId: sid,
        currency: opts.currency ?? 'USD',
        timezone: opts.timezone ?? 'UTC',
        now: trade.openedAt,
        minSample: 20,
      });
      const active = result.evaluations
        .filter((e) => e.triggered && CORE_COMMITMENT_TYPES.includes(e.ruleId))
        .map((e) => e.ruleId);
      const crossed = active.filter((r) => !seen.has(r));
      crossed.forEach((r) => seen.add(r));
      rows.push({ tradeId: trade.id, crossed, active });
    });
  });
  return rows;
}
