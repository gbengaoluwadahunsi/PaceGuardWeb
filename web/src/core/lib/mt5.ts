import type { DerivConnectionState, Outcome, Trade } from '../types';

const SESSION_GAP_MS = 30 * 60 * 1000;
const DT = String.raw`(\d{4}\.\d{2}\.\d{2}\s+\d{2}:\d{2}:\d{2})`;
const NUM = String.raw`(-?\s?[\d\s]*\d(?:\.\d+)?)`;
// Positions row: open time, position, symbol, type, volume, open price, [S/L], [T/P],
// close time, close price, then optionally commission, swap, profit.
const POSITION_ROW = new RegExp(
  String.raw`${DT}\s+(\d+)\s+(\S+)\s+(buy|sell)\s+([\d.]+)\s+([\d.]+)\s+(?:([\d.]+)\s+)?(?:([\d.]+)\s+)?${DT}\s+([\d.]+)(?:\s+${NUM}\s+${NUM}\s+${NUM})?`,
  'i'
);

const toIso = (mt5Time: string) => {
  // MT5 report times are server time (UTC on Deriv); "2026.12.02 10:24:40" -> ISO
  const [d, t] = mt5Time.trim().split(/\s+/);
  return `${d.replace(/\./g, '-')}T${t}Z`;
};
const num = (s: string | undefined) => (s == null ? null : Number(s.replace(/\s/g, '')));
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface Mt5Import {
  account: DerivConnectionState;
  trades: Trade[];
  /** Rows where profit was not in the text and had to be computed from prices. */
  computedProfit: number;
}

/**
 * Reads closed positions from MT5 "Trade History Report" text (copied from the
 * report or from the History tab). Only the Positions rows are used.
 */
export function parseMt5History(text: string, opts: { contractSize?: number } = {}): Mt5Import {
  const contractSize = opts.contractSize ?? 1;
  const accountId = text.match(/Account:\s*(\d+)/i)?.[1] ?? 'MT5';
  const currency = text.match(/Account:\s*\d+\s*\((\w{3})/i)?.[1] ?? 'USD';

  const rows: Array<Omit<Trade, 'sessionId'>> = [];
  let computedProfit = 0;
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.replace(/\t/g, ' ').match(POSITION_ROW);
    if (!m) continue;
    const [, openT, position, symbol, type, vol, openP, , , closeT, closeP, , , profitS] = m;
    if (seen.has(position)) continue;
    seen.add(position);
    const volume = Number(vol);
    const open = Number(openP);
    const close = Number(closeP);
    let profit = num(profitS);
    if (profit == null || Number.isNaN(profit)) {
      profit = round2((close - open) * volume * contractSize * (type.toLowerCase() === 'buy' ? 1 : -1));
      computedProfit += 1;
    }
    const outcome: Outcome = profit > 0 ? 'win' : profit < 0 ? 'loss' : 'break_even';
    rows.push({
      id: `mt5-${accountId}-${position}`,
      userId: accountId,
      accountId,
      source: 'deriv',
      provider: 'deriv-mt5-demo',
      providerContractId: position,
      stake: volume,
      payout: round2(volume + profit),
      profit,
      currency,
      outcome,
      openedAt: toIso(openT),
      closedAt: toIso(closeT),
      receivedAt: new Date().toISOString(),
      simulated: false,
      raw: { symbol, type: type.toLowerCase(), openPrice: open, closePrice: close, volume },
    });
  }

  rows.sort((a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt));
  let session = 1;
  let last = 0;
  const trades: Trade[] = rows.map((t) => {
    const opened = Date.parse(t.openedAt);
    if (last && opened - last > SESSION_GAP_MS) session += 1;
    last = opened;
    return { ...t, sessionId: `mt5-${accountId}-s${session}` };
  });

  return {
    account: {
      accountId,
      currency,
      balance: 0,
      lastSyncedAt: new Date().toISOString(),
      isVirtual: true,
      platform: 'mt5',
    },
    trades,
    computedProfit,
  };
}
