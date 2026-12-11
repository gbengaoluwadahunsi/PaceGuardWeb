import type { Outcome, Trade } from '../types';

/** One closed contract from Deriv's `profit_table` response. */
export type DerivProfitTableTx = {
  contract_id?: number | string;
  buy_price?: number | string;
  sell_price?: number | string;
  payout?: number | string;
  purchase_time?: number;
  sell_time?: number;
  shortcode?: string;
  longcode?: string;
  symbol?: string;
  underlying_symbol?: string;
  transaction_id?: number | string;
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Pure normaliser shared by the browser sync and the local alert monitor.
 * Sessions are split after a 30-minute gap, matching the app's replay path.
 */
export function normalizeProfitTable(
  transactions: DerivProfitTableTx[],
  accountId: string,
  currency: string
): Trade[] {
  const sorted = transactions
    .filter((tx) => tx.purchase_time && tx.sell_time)
    .slice()
    .sort((a, b) => (a.purchase_time ?? 0) - (b.purchase_time ?? 0));

  const trades: Trade[] = [];
  let sessionIndex = 1;
  let lastOpenedMs = 0;

  for (let i = 0; i < sorted.length; i++) {
    const tx = sorted[i];
    const openedMs = (tx.purchase_time ?? 0) * 1000;
    const closedMs = (tx.sell_time ?? tx.purchase_time ?? 0) * 1000;
    if (lastOpenedMs && openedMs - lastOpenedMs > 30 * 60 * 1000) {
      sessionIndex += 1;
    }
    lastOpenedMs = openedMs;

    const stake = round2(Number(tx.buy_price) || 0);
    const sellPrice = round2(Number(tx.sell_price) || 0);
    const profit = round2(sellPrice - stake);
    const outcome: Outcome =
      profit > 0 ? 'win' : profit < 0 ? 'loss' : 'break_even';
    const contractId = String(tx.contract_id ?? tx.transaction_id ?? i + 1);

    trades.push({
      id: `deriv-${accountId}-${contractId}`,
      userId: accountId,
      accountId,
      sessionId: `deriv-${accountId}-s${sessionIndex}`,
      source: 'deriv',
      provider: 'deriv-demo',
      providerContractId: contractId,
      stake,
      payout: sellPrice,
      profit,
      currency,
      outcome,
      openedAt: new Date(openedMs).toISOString(),
      closedAt: new Date(closedMs).toISOString(),
      receivedAt: new Date().toISOString(),
      simulated: false,
      raw: {
        shortcode: tx.shortcode,
        longcode: tx.longcode,
        symbol: tx.underlying_symbol ?? tx.symbol,
        transaction_id: tx.transaction_id,
      },
    });
  }

  return trades;
}
