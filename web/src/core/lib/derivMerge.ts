import type { Trade } from '../types';

export const DERIV_SESSION_GAP_MS = 30 * 60 * 1000;

function sessionIndex(id: string | null | undefined): number {
  const match = /-s(\d+)$/.exec(id || '');
  return match ? Number(match[1]) : 0;
}

/**
 * Merge a freshly fetched Deriv `profit_table` window into the trades already
 * stored locally. Existing trades keep their session IDs, so live appends do
 * not renumber (and therefore silently discard) earlier sessions. Brand-new
 * trades join the previous session unless they are more than 30 minutes after
 * it, in which case they open the next session.
 */
export function mergeDerivTrades(
  existing: Trade[],
  incoming: Trade[],
  accountId: string
): Trade[] {
  const existingIds = new Set(existing.map((trade) => trade.id));
  const byId = new Map<string, Trade>();
  for (const trade of existing) byId.set(trade.id, trade);
  for (const trade of incoming) {
    if (!byId.has(trade.id)) byId.set(trade.id, trade);
  }

  const all = [...byId.values()].sort(
    (a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
  );

  let maxIndex = 0;
  for (const trade of all) {
    maxIndex = Math.max(maxIndex, sessionIndex(trade.sessionId));
  }

  for (let i = 0; i < all.length; i++) {
    const trade = all[i];
    if (existingIds.has(trade.id) && trade.sessionId) continue;

    const previous = i > 0 ? all[i - 1] : null;
    const gap = previous
      ? new Date(trade.openedAt).getTime() -
        new Date(previous.openedAt).getTime()
      : Number.POSITIVE_INFINITY;

    if (!previous || gap > DERIV_SESSION_GAP_MS) {
      maxIndex += 1;
      trade.sessionId = `deriv-${accountId}-s${maxIndex}`;
    } else if (previous.sessionId) {
      trade.sessionId = previous.sessionId;
    } else {
      maxIndex += 1;
      trade.sessionId = `deriv-${accountId}-s${maxIndex}`;
    }
  }

  return all;
}
