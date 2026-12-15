import type { DerivConnectionState, Outcome, Trade } from '../types';

// Vite proxies this path to Alpaca's paper-only host. There is deliberately no
// live trading host in the client integration.
const PAPER_API = '/alpaca-paper';
const SESSION_GAP_MS = 30 * 60 * 1000;

export interface AlpacaFill {
  activity_type?: string;
  id?: string;
  order_id?: string;
  symbol?: string;
  side?: 'buy' | 'sell' | 'sell_short' | string;
  qty?: string | number;
  price?: string | number;
  transaction_time?: string;
  date?: string;
}

export interface AlpacaPaperSnapshot {
  account: DerivConnectionState & { equity: number };
  trades: Trade[];
  openPositions: number;
  fillCount: number;
}

type AlpacaAccount = {
  id?: string;
  account_number?: string;
  currency?: string;
  cash?: string | number;
  equity?: string | number;
  status?: string;
};

type AlpacaPosition = { symbol?: string };

async function paperFetch<T>(path: string, key: string, secret: string): Promise<T> {
  const response = await fetch(`${PAPER_API}${path}`, {
    headers: {
      Accept: 'application/json',
      'APCA-API-KEY-ID': key,
      'APCA-API-SECRET-KEY': secret,
    },
    cache: 'no-store',
  });
  const body = await response.text();
  let data: unknown;
  try {
    data = body ? JSON.parse(body) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('Alpaca rejected these credentials. Use the API key and secret for your Paper Trading account.');
    }
    const message = data && typeof data === 'object' && 'message' in data
      ? String((data as { message: unknown }).message)
      : `Alpaca Paper API returned HTTP ${response.status}.`;
    throw new Error(message);
  }
  return data as T;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Match chronological stock fills into realized long/short position closes. */
export function normalizeAlpacaFills(
  fills: AlpacaFill[],
  accountId: string,
  currency: string,
): Trade[] {
  const positions = new Map<string, { qty: number; avgPrice: number; openedAt: string; side: 'buy' | 'sell' }>();
  const ordered = fills
    .filter((fill) => fill.activity_type === 'FILL' && fill.symbol && fill.transaction_time && Number(fill.qty) > 0)
    .slice()
    .sort((a, b) => Date.parse(a.transaction_time || '') - Date.parse(b.transaction_time || ''));
  const closed: Trade[] = [];

  for (const fill of ordered) {
    const symbol = String(fill.symbol);
    const signedQty = fill.side === 'buy' ? Number(fill.qty) : -Number(fill.qty);
    const price = Number(fill.price);
    if (!Number.isFinite(signedQty) || !Number.isFinite(price) || price <= 0) continue;
    const at = new Date(String(fill.transaction_time || fill.date)).toISOString();
    const previous = positions.get(symbol) ?? { qty: 0, avgPrice: 0, openedAt: at, side: 'buy' as const };

    if (previous.qty === 0 || Math.sign(previous.qty) === Math.sign(signedQty)) {
      const newQty = previous.qty + signedQty;
      const avgPrice = previous.qty === 0
        ? price
        : (Math.abs(previous.qty) * previous.avgPrice + Math.abs(signedQty) * price) / Math.abs(newQty);
      positions.set(symbol, {
        qty: newQty,
        avgPrice,
        openedAt: previous.qty === 0 ? at : previous.openedAt,
        side: newQty < 0 ? 'sell' : 'buy',
      });
      continue;
    }

    const closedQty = Math.min(Math.abs(previous.qty), Math.abs(signedQty));
    const stake = round2(closedQty * previous.avgPrice);
    const profit = round2(closedQty * (price - previous.avgPrice) * Math.sign(previous.qty));
    const outcome: Outcome = profit > 0 ? 'win' : profit < 0 ? 'loss' : 'break_even';
    const fillId = String(fill.id || fill.order_id || `${symbol}-${fill.transaction_time}`);
    closed.push({
      id: `alpaca-${accountId}-${fillId}`,
      userId: accountId,
      accountId,
      sessionId: '',
      source: 'alpaca',
      provider: 'alpaca-paper',
      providerContractId: fillId,
      stake,
      payout: Math.max(0, round2(stake + profit)),
      profit,
      currency,
      outcome,
      openedAt: previous.openedAt,
      closedAt: at,
      receivedAt: new Date().toISOString(),
      simulated: false,
      raw: {
        symbol,
        side: previous.side,
        quantity: closedQty,
        averageEntryPrice: previous.avgPrice,
        exitPrice: price,
        orderId: fill.order_id,
        fillId,
      },
    });

    const remainder = previous.qty + signedQty;
    if (remainder === 0) positions.delete(symbol);
    else if (Math.sign(remainder) !== Math.sign(previous.qty)) {
      positions.set(symbol, { qty: remainder, avgPrice: price, openedAt: at, side: remainder < 0 ? 'sell' : 'buy' });
    } else positions.set(symbol, { ...previous, qty: remainder });
  }

  closed.sort((a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt));
  let session = 1;
  let lastOpened = 0;
  return closed.map((trade) => {
    const opened = Date.parse(trade.openedAt);
    if (lastOpened && opened - lastOpened > SESSION_GAP_MS) session += 1;
    lastOpened = opened;
    return { ...trade, sessionId: `alpaca-${accountId}-s${session}` };
  });
}

export async function fetchAlpacaPaperSnapshot(keyInput: string, secretInput: string): Promise<AlpacaPaperSnapshot> {
  const key = keyInput.trim();
  const secret = secretInput.trim();
  if (!key || !secret) throw new Error('Enter both Alpaca Paper API credentials.');

  const after = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({ direction: 'asc', page_size: '100', after });
  const [rawAccount, activities, positions] = await Promise.all([
    paperFetch<AlpacaAccount>('/v2/account', key, secret),
    paperFetch<AlpacaFill[]>(`/v2/account/activities/FILL?${params.toString()}`, key, secret),
    paperFetch<AlpacaPosition[]>('/v2/positions', key, secret),
  ]);

  const accountId = String(rawAccount.id || rawAccount.account_number || 'ALPACA-PAPER');
  const currency = String(rawAccount.currency || 'USD');
  const account: DerivConnectionState & { equity: number } = {
    accountId,
    currency,
    balance: Number(rawAccount.cash) || 0,
    equity: Number(rawAccount.equity) || 0,
    lastSyncedAt: new Date().toISOString(),
    isVirtual: true,
    platform: 'alpaca',
  };
  return {
    account,
    trades: normalizeAlpacaFills(activities, accountId, currency),
    openPositions: positions.length,
    fillCount: activities.length,
  };
}

export type AlpacaStreamStatus = 'connecting' | 'live' | 'error' | 'stopped';

export function startAlpacaPaperStream(
  key: string,
  secret: string,
  handlers: {
    onData: (snapshot: AlpacaPaperSnapshot) => void;
    onStatus?: (status: AlpacaStreamStatus, detail?: string) => void;
  },
): () => void {
  let stopped = false;
  let busy = false;
  handlers.onStatus?.('connecting');
  const sync = async () => {
    if (stopped || busy) return;
    busy = true;
    try {
      const snapshot = await fetchAlpacaPaperSnapshot(key, secret);
      if (stopped) return;
      handlers.onData(snapshot);
      handlers.onStatus?.('live');
    } catch (error) {
      if (!stopped) handlers.onStatus?.('error', error instanceof Error ? error.message : 'Alpaca Paper sync failed.');
    } finally {
      busy = false;
    }
  };
  void sync();
  const timer = window.setInterval(() => void sync(), 15_000);
  return () => {
    stopped = true;
    window.clearInterval(timer);
    handlers.onStatus?.('stopped');
  };
}
