import { storage as AsyncStorage } from './storage';
import type { DerivConnectionState, Outcome, Trade } from '../types';

const DERIV_TOKEN_KEY = 'paceguard:deriv_demo_token';
const DERIV_APP_ID_KEY = 'paceguard:deriv_app_id';
const DERIV_API_BASE = 'https://api.derivws.com';

type DerivOptionsAccount = {
  account_id?: string;
  id?: string;
  account_type?: string;
  balance?: number | string;
  currency?: string;
  status?: string;
};

type DerivAccountsResponse = {
  data?: DerivOptionsAccount[];
  error?: { message?: string; code?: string };
  message?: string;
  errors?: Array<{ message?: string }>;
};

type DerivOtpResponse = {
  data?: { url?: string; otp?: string };
  url?: string;
  otp?: string;
  error?: { message?: string; code?: string };
  message?: string;
  errors?: Array<{ message?: string }>;
};

type DerivProfitTableTx = {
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

type DerivProfitTableRes = {
  profit_table?: {
    transactions?: DerivProfitTableTx[];
  };
  error?: { message?: string; code?: string };
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function saveDerivToken(
  token: string,
  appId?: string
): Promise<void> {
  await AsyncStorage.setItem(DERIV_TOKEN_KEY, token.trim());
  const cleanAppId = (appId ?? '').trim();
  if (cleanAppId) {
    await AsyncStorage.setItem(DERIV_APP_ID_KEY, cleanAppId);
  } else {
    await AsyncStorage.removeItem(DERIV_APP_ID_KEY);
  }
}

export async function loadDerivToken(): Promise<string | null> {
  return AsyncStorage.getItem(DERIV_TOKEN_KEY);
}

export async function loadDerivCredentials(): Promise<{
  token: string | null;
  appId: string | null;
}> {
  const [token, appId] = await Promise.all([
    AsyncStorage.getItem(DERIV_TOKEN_KEY),
    AsyncStorage.getItem(DERIV_APP_ID_KEY),
  ]);
  return { token, appId };
}

export async function clearDerivToken(): Promise<void> {
  await Promise.all([
    AsyncStorage.removeItem(DERIV_TOKEN_KEY),
    AsyncStorage.removeItem(DERIV_APP_ID_KEY),
  ]);
}

function extractApiError(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const obj = body as {
      error?: { message?: string };
      message?: string;
      errors?: Array<{ message?: string }>;
    };
    const msg =
      obj.error?.message || obj.message || obj.errors?.[0]?.message || '';
    if (msg) return msg;
  }
  return `Deriv API returned HTTP ${status}.`;
}

async function derivFetchJson<T>(
  path: string,
  init: RequestInit,
  timeoutMs = 15000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${DERIV_API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: T | null = null;
    try {
      json = text ? (JSON.parse(text) as T) : null;
    } catch {
      json = null;
    }
    if (!res.ok) {
      const detail = extractApiError(json, res.status);
      if (res.status === 401 && /app.?id/i.test(detail)) {
        throw new Error(
          `${detail} Enter your Deriv App ID from developers.deriv.com.`
        );
      }
      throw new Error(detail);
    }
    if (!json) {
      throw new Error('Empty response from Deriv API.');
    }
    return json;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Deriv API timed out. Check your connection and try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeTransactions(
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

export async function fetchDerivDemoTrades(
  token: string,
  appId?: string
): Promise<{ account: DerivConnectionState; trades: Trade[] }> {
  const cleanToken = token.trim();
  const cleanAppId = (appId ?? '').trim();
  if (!cleanToken) {
    throw new Error('Enter your Deriv API token.');
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${cleanToken}`,
    Accept: 'application/json',
  };
  if (cleanAppId) {
    headers['Deriv-App-ID'] = cleanAppId;
  }

  // 1. Fetch Options trading accounts via Deriv REST API
  const accountsRes = await derivFetchJson<
    DerivAccountsResponse | DerivOptionsAccount[]
  >('/trading/v1/options/accounts', {
    method: 'GET',
    headers,
  });

  const accounts = Array.isArray(accountsRes)
    ? accountsRes
    : Array.isArray(accountsRes.data)
      ? accountsRes.data
      : [];

  if (!accounts.length) {
    throw new Error(
      'No Options trading accounts found for this token. Create a Demo Options account in your Deriv dashboard first.'
    );
  }

  const demoAccount =
    accounts.find(
      (a) => String(a.account_type || '').toLowerCase() === 'demo'
    ) ??
    accounts.find((a) => {
      const id = String(a.account_id ?? a.id ?? '').toUpperCase();
      return id.startsWith('DOT') || id.startsWith('VRTC');
    });

  if (!demoAccount) {
    throw new Error(
      'Only real-money accounts were found on this token. Use a Deriv Demo Options account.'
    );
  }

  const accountId = String(demoAccount.account_id ?? demoAccount.id ?? 'DEMO');
  const currency = String(demoAccount.currency || 'USD');
  const balance = Number(demoAccount.balance) || 0;

  // 2. Request a short-lived WebSocket OTP for the Demo account
  const otpRes = await derivFetchJson<DerivOtpResponse>(
    `/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
    }
  );

  const otp = otpRes.data?.otp ?? otpRes.otp;
  const wsUrl =
    otpRes.data?.url ??
    otpRes.url ??
    (otp
      ? `wss://api.derivws.com/trading/v1/options/ws/demo?otp=${encodeURIComponent(otp)}`
      : '');

  if (!wsUrl) {
    throw new Error('Could not obtain a WebSocket session URL from Deriv API.');
  }

  // 3. Connect to authenticated Demo WebSocket and fetch closed contracts (profit_table)
  return new Promise((resolve, reject) => {
    let settled = false;
    const ws = new WebSocket(wsUrl);

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore close error
      }
      fn();
    };

    const timer = setTimeout(() => {
      finish(() =>
        reject(
          new Error(
            'Deriv WebSocket timed out. Check your connection and try again.'
          )
        )
      );
    }, 15000);

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          profit_table: 1,
          description: 1,
          limit: 100,
          offset: 0,
          // newest first, so the latest session is always included; trades are re-sorted by time on import
          sort: 'DESC',
          req_id: 1,
        })
      );
    };

    ws.onerror = () => {
      finish(() =>
        reject(new Error('Could not connect to Deriv Demo WebSocket.'))
      );
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as DerivProfitTableRes;
        if (msg.error) {
          finish(() =>
            reject(new Error(msg.error?.message || 'Deriv API error.'))
          );
          return;
        }
        if (msg.profit_table) {
          const transactions = msg.profit_table.transactions ?? [];
          const trades = normalizeTransactions(
            transactions,
            accountId,
            currency
          );
          const account: DerivConnectionState = {
            accountId,
            currency,
            balance,
            lastSyncedAt: new Date().toISOString(),
            isVirtual: true,
          };
          finish(() => resolve({ account, trades }));
        }
      } catch {
        finish(() => reject(new Error('Unexpected response from Deriv API.')));
      }
    };
  });
}
