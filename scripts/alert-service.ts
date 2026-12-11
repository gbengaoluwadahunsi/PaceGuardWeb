/**
 * PaceGuard local alert service.
 *
 * Keeps the read-only Deriv demo check running when the browser tab is closed,
 * evaluates new closed trades with the same deterministic engine as the app,
 * and delivers Web Push notifications through a service worker.
 *
 * Local-only by design: binds to 127.0.0.1, stores state under .data/, and reads
 * the Deriv demo token from the root .env (server-side only; never VITE_*).
 *
 *   npm run alerts                 # start the monitor + push server
 *   npm run alerts -- --once --fixture --dry-run --alert-existing
 *
 * Production would run this behind auth and per-user encrypted tokens; this
 * local version is the proof and demo harness.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';
import {
  analyze,
  DEFAULT_MIN_SAMPLE,
  ENGINE_VERSION,
} from '../web/src/core/engine/index.ts';
import {
  buildRules,
  DEFAULT_COMMITMENTS,
} from '../web/src/core/data/constitution.ts';
import { normalizeProfitTable } from '../web/src/core/lib/derivNormalize.ts';
import { generate, SEED } from '../web/src/core/simulator.ts';
import type { Commitments, Rule, Trade } from '../web/src/core/types.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = join(ROOT, '.data');
const STATE_FILE = join(DATA_DIR, 'alerts.json');
const VAPID_FILE = join(DATA_DIR, 'vapid.json');
const DERIV_API_BASE = 'https://api.derivws.com';

try {
  // Node 22: load the repo-root .env without adding a dependency.
  process.loadEnvFile(join(ROOT, '.env'));
} catch {
  // .env is optional; real environment variables still work.
}

const args = new Set(process.argv.slice(2));
const once = args.has('--once');
const fixture = args.has('--fixture');
const dryRun = args.has('--dry-run');
const alertExisting = args.has('--alert-existing') || (once && fixture);

const PORT = Number(process.env.ALERT_PORT ?? 4100);
const HOST = process.env.ALERT_HOST ?? '127.0.0.1';
const INTERVAL_MS = Math.max(
  5000,
  Number(process.env.ALERT_INTERVAL_MS ?? 15000)
);
const TOKEN = (
  process.env.DERIV_DEMO_TOKEN ??
  process.env.VITE_DERIV_DEMO_TOKEN ??
  ''
).trim();
const APP_ID = (
  process.env.DERIV_DEMO_APP_ID ??
  process.env.VITE_DERIV_DEMO_APP_ID ??
  ''
).trim();
const tokenFromVite =
  !process.env.DERIV_DEMO_TOKEN && Boolean(process.env.VITE_DERIV_DEMO_TOKEN);
const ALLOWED_ORIGINS = (process.env.ALERT_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

/* ------------------------------------------------------------------ state */

type StoredSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
};

type StoredContext = {
  accountId: string;
  currency: string;
  timezone: string;
  constitutionName: string;
  constitutionVersion: number;
  rules: Rule[];
  commitments?: Commitments;
};

type PreviewEvent = {
  at: string;
  ruleId: string;
  title: string;
  message: string;
  tradeNumber: number | null;
  dedupeKey: string;
  pushed: boolean;
};

type AlertState = {
  subscriptions: StoredSubscription[];
  context: StoredContext | null;
  delivered: Record<string, string>;
  lastCheckedAt: string | null;
  lastEvents: PreviewEvent[];
};

const emptyState: AlertState = {
  subscriptions: [],
  context: null,
  delivered: {},
  lastCheckedAt: null,
  lastEvents: [],
};

let state: AlertState = emptyState;
let lastMonitorError: string | null = null;
let monitorRunning = false;
let seeded = false;

async function loadState(): Promise<void> {
  try {
    const raw = JSON.parse(await readFile(STATE_FILE, 'utf8')) as Partial<AlertState>;
    state = {
      subscriptions: Array.isArray(raw.subscriptions) ? raw.subscriptions : [],
      context: raw.context ?? null,
      delivered:
        raw.delivered && typeof raw.delivered === 'object' ? raw.delivered : {},
      lastCheckedAt: raw.lastCheckedAt ?? null,
      lastEvents: Array.isArray(raw.lastEvents) ? raw.lastEvents : [],
    };
  } catch {
    state = { ...emptyState };
  }
}

async function saveState(): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
  await rename(tmp, STATE_FILE);
}

/* ------------------------------------------------------------------ vapid */

type VapidKeys = { publicKey: string; privateKey: string };

async function loadVapid(): Promise<VapidKeys> {
  const envPublic = (process.env.VAPID_PUBLIC_KEY ?? '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY ?? '').trim();
  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate };
  }

  if (existsSync(VAPID_FILE)) {
    try {
      const keys = JSON.parse(await readFile(VAPID_FILE, 'utf8')) as VapidKeys;
      if (keys.publicKey && keys.privateKey) return keys;
    } catch {
      // regenerate a broken file
    }
  }

  const keys = generateVAPIDKeys();
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(VAPID_FILE, JSON.stringify(keys, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  return keys;
}

/* ------------------------------------------------------------------ deriv */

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
  error?: { message?: string };
  message?: string;
};

type DerivOtpResponse = {
  data?: { url?: string; otp?: string };
  url?: string;
  otp?: string;
  error?: { message?: string };
  message?: string;
};

async function derivJson<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${DERIV_API_BASE}${path}`, {
    ...init,
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let json: T | null = null;
  try {
    json = text ? (JSON.parse(text) as T) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const detail =
      (json as { error?: { message?: string }; message?: string } | null)
        ?.error?.message ||
      (json as { message?: string } | null)?.message ||
      `Deriv API returned HTTP ${res.status}.`;
    throw new Error(detail);
  }
  if (!json) throw new Error('Empty response from Deriv API.');
  return json;
}

async function openDemoSession(): Promise<{
  accountId: string;
  currency: string;
  wsUrl: string;
}> {
  if (!TOKEN) throw new Error('DERIV_DEMO_TOKEN is not set in .env.');
  const headers: Record<string, string> = {
    Authorization: `Bearer ${TOKEN}`,
    Accept: 'application/json',
  };
  if (APP_ID) headers['Deriv-App-ID'] = APP_ID;

  const accountsRes = await derivJson<
    DerivAccountsResponse | DerivOptionsAccount[]
  >('/trading/v1/options/accounts', { method: 'GET', headers });
  const accounts = Array.isArray(accountsRes)
    ? accountsRes
    : Array.isArray(accountsRes.data)
      ? accountsRes.data
      : [];
  if (!accounts.length) {
    throw new Error('No Options accounts found for this token.');
  }

  const demo =
    accounts.find(
      (a) => String(a.account_type || '').toLowerCase() === 'demo'
    ) ??
    accounts.find((a) => {
      const id = String(a.account_id ?? a.id ?? '').toUpperCase();
      return id.startsWith('DOT') || id.startsWith('VRTC');
    });
  if (!demo) {
    throw new Error('Only real-money accounts found; use a Deriv Demo token.');
  }

  const accountId = String(demo.account_id ?? demo.id ?? 'DEMO');
  const currency = String(demo.currency || 'USD');

  const otpRes = await derivJson<DerivOtpResponse>(
    `/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`,
    {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
    }
  );
  const otp = otpRes.data?.otp ?? otpRes.otp;
  const wsUrl =
    otpRes.data?.url ??
    otpRes.url ??
    (otp
      ? `wss://api.derivws.com/trading/v1/options/ws/demo?otp=${encodeURIComponent(otp)}`
      : '');
  if (!wsUrl) throw new Error('Deriv did not return a WebSocket URL.');

  return { accountId, currency, wsUrl };
}

async function fetchProfitTable(wsUrl: string): Promise<unknown[]> {
  return new Promise((resolvePromise, reject) => {
    const ws = new WebSocket(wsUrl);
    let settled = false;
    const timer = setTimeout(() => {
      finish(() => reject(new Error('Deriv WebSocket timed out.')));
    }, 15000);

    function finish(fn: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      fn();
    }

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          profit_table: 1,
          description: 1,
          limit: 100,
          offset: 0,
          sort: 'DESC',
          req_id: 1,
        })
      );
    };
    ws.onerror = () => {
      finish(() => reject(new Error('Could not connect to Deriv WebSocket.')));
    };
    ws.onclose = () => {
      if (!settled) {
        finish(() => reject(new Error('Deriv WebSocket closed.')));
      }
    };
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          profit_table?: { transactions?: unknown[] };
          error?: { message?: string };
        };
        if (msg.error) {
          finish(() => reject(new Error(msg.error?.message || 'Deriv error.')));
          return;
        }
        if (msg.profit_table) {
          finish(() => resolvePromise(msg.profit_table?.transactions ?? []));
        }
      } catch {
        finish(() => reject(new Error('Unexpected Deriv response.')));
      }
    };
  });
}

/* --------------------------------------------------------------- analysis */

function fixtureTrades(): Trade[] {
  const sim = generate('escalation', { seed: SEED });
  return [...sim.history, ...sim.current].sort(
    (a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
  );
}

function contextRules(context: StoredContext | null): Rule[] {
  return context?.rules?.length ? context.rules : buildRules(DEFAULT_COMMITMENTS);
}

function analyse(trades: Trade[], context: StoredContext | null) {
  const ordered = trades
    .slice()
    .sort((a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime());
  const latest = ordered[ordered.length - 1];
  const sessionTrades = latest
    ? ordered.filter((t) => t.sessionId === latest.sessionId)
    : [];
  const result = analyze({
    trades: ordered,
    constitution: { rules: contextRules(context) },
    sessionId: latest?.sessionId ?? null,
    currency: context?.currency || 'USD',
    timezone: context?.timezone || 'UTC',
    now: latest?.openedAt ?? new Date().toISOString(),
    minSample: DEFAULT_MIN_SAMPLE,
  });
  return { result, ordered, sessionTrades };
}

function tradeNumberFor(
  event: { relatedTradeIds?: string[] },
  sessionTrades: Trade[]
): number | null {
  const ids = event.relatedTradeIds ?? [];
  const idx = sessionTrades.findIndex((t) => ids.includes(t.id));
  return idx >= 0 ? idx + 1 : null;
}

async function sendPush(
  title: string,
  body: string,
  tag: string
): Promise<number> {
  if (dryRun) {
    return 0;
  }
  let sent = 0;
  const keep: StoredSubscription[] = [];
  for (const sub of state.subscriptions) {
    try {
      await sendNotification(
        sub as unknown as Parameters<typeof sendNotification>[0],
        JSON.stringify({ title, body, tag, url: '/home' })
      );
      sent += 1;
      keep.push(sub);
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        console.log('[alerts] removed expired push subscription');
      } else {
        keep.push(sub);
        console.error('[alerts] push failed', status ?? (error as Error).message);
      }
    }
  }
  if (keep.length !== state.subscriptions.length) {
    state.subscriptions = keep;
    await saveState();
  }
  return sent;
}

type CheckSummary = {
  trades: number;
  events: number;
  pushed: number;
  seeded: number;
  detail?: string;
};

async function runOnce(): Promise<CheckSummary> {
  if (monitorRunning) return { trades: 0, events: 0, pushed: 0, seeded: 0 };
  monitorRunning = true;
  const summary: CheckSummary = { trades: 0, events: 0, pushed: 0, seeded: 0 };
  try {
    let trades: Trade[];
    let context = state.context;
    if (fixture) {
      trades = fixtureTrades();
      if (!context) {
        context = {
          accountId: 'fixture',
          currency: 'USD',
          timezone: 'UTC',
          constitutionName: 'Demo Constitution',
          constitutionVersion: 1,
          rules: buildRules(DEFAULT_COMMITMENTS),
          commitments: DEFAULT_COMMITMENTS,
        };
      }
    } else {
      if (!TOKEN) {
        summary.detail = 'DERIV_DEMO_TOKEN not set';
        return summary;
      }
      if (!state.context) {
        summary.detail = 'Waiting for Constitution context from the app';
        return summary;
      }
      const session = await openDemoSession();
      const raw = await fetchProfitTable(session.wsUrl);
      trades = normalizeProfitTable(
        raw as Parameters<typeof normalizeProfitTable>[0],
        session.accountId,
        session.currency
      );
      context = {
        ...state.context,
        accountId: state.context.accountId || session.accountId,
        currency: state.context.currency || session.currency,
      };
    }

    summary.trades = trades.length;
    if (!trades.length) return summary;

    const { result, sessionTrades } = analyse(trades, context);
    const risk = result.events.filter((e) => e.kind !== 'positive');
    summary.events = risk.length;

    const now = new Date().toISOString();
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    for (const [key, at] of Object.entries(state.delivered)) {
      if (new Date(at).getTime() < cutoff) delete state.delivered[key];
    }

    const version = context?.constitutionVersion ?? 0;
    const deliveryKey = (dedupeKey: string) => `${version}:${dedupeKey}`;

    if (
      !seeded &&
      !alertExisting &&
      Object.keys(state.delivered).length === 0
    ) {
      for (const e of risk) state.delivered[deliveryKey(e.dedupeKey)] = now;
      summary.seeded = risk.length;
      seeded = true;
      state.lastCheckedAt = now;
      console.log(
        `[alerts] seeded ${risk.length} existing event(s); future crossings will alert`
      );
      await saveState();
      return summary;
    }
    seeded = true;

    for (const e of risk) {
      const key = deliveryKey(e.dedupeKey);
      if (state.delivered[key]) continue;
      const tradeNumber = tradeNumberFor(e, sessionTrades);
      const title = e.title || e.ruleId;
      const body =
        (tradeNumber ? `Trade ${tradeNumber} · ` : '') +
        (e.message || 'A commitment was crossed.');
      const pushed = await sendPush(`PaceGuard · ${title}`, body, key);
      state.delivered[key] = now;
      summary.pushed += pushed > 0 ? 1 : 0;
      state.lastEvents.unshift({
        at: now,
        ruleId: e.ruleId,
        title,
        message: body,
        tradeNumber,
        dedupeKey: key,
        pushed: pushed > 0 || dryRun,
      });
      state.lastEvents = state.lastEvents.slice(0, 20);
      console.log(
        `[alerts] ${tradeNumber ? `trade ${tradeNumber} · ` : ''}${title} — ${body}`
      );
    }

    state.lastCheckedAt = now;
    lastMonitorError = null;
    await saveState();
    return summary;
  } catch (error) {
    lastMonitorError = error instanceof Error ? error.message : String(error);
    console.error('[alerts] check failed:', lastMonitorError);
    return { ...summary, detail: lastMonitorError };
  } finally {
    monitorRunning = false;
  }
}

/* ------------------------------------------------------------------ http */

function cors(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin ?? '';
  let allowed = false;
  try {
    const url = new URL(origin);
    allowed =
      url.hostname === 'localhost' ||
      url.hostname === '127.0.0.1' ||
      ALLOWED_ORIGINS.includes(origin);
  } catch {
    allowed = false;
  }
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 256 * 1024) throw new Error('Body too large');
    chunks.push(buf);
  }
  if (!chunks.length) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    throw new Error('Invalid JSON');
  }
}

function health() {
  return {
    ok: true,
    service: 'paceguard-alerts',
    engineVersion: ENGINE_VERSION,
    monitoring:
      (Boolean(TOKEN) || fixture) && (fixture || Boolean(state.context)),
    hasToken: Boolean(TOKEN),
    fixture,
    dryRun,
    subscriptions: state.subscriptions.length,
    lastCheckedAt: state.lastCheckedAt,
    lastError: lastMonitorError,
    pushPublicKeyAvailable: true,
    context: state.context
      ? {
          accountId: state.context.accountId,
          version: state.context.constitutionVersion,
          rules: state.context.rules.length,
        }
      : null,
    delivered: Object.keys(state.delivered).length,
  };
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  publicKey: string
): Promise<void> {
  cors(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? HOST}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    json(res, 200, health());
    return;
  }

  if (req.method === 'GET' && url.pathname === '/push/public-key') {
    json(res, 200, { publicKey });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/push/subscribe') {
    const body = await readJson(req);
    const sub = body.subscription as
      | { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
      | undefined;
    if (
      !sub?.endpoint ||
      !/^https?:\/\//.test(sub.endpoint) ||
      !sub.keys?.p256dh ||
      !sub.keys.auth
    ) {
      json(res, 400, { error: 'Invalid push subscription' });
      return;
    }
    const stored: StoredSubscription = {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      createdAt: new Date().toISOString(),
    };
    state.subscriptions = [
      ...state.subscriptions.filter((s) => s.endpoint !== stored.endpoint),
      stored,
    ];
    await saveState();
    console.log(`[alerts] subscription saved (${state.subscriptions.length})`);
    json(res, 200, { ok: true, count: state.subscriptions.length });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/push/unsubscribe') {
    const body = await readJson(req);
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint : '';
    state.subscriptions = state.subscriptions.filter(
      (s) => s.endpoint !== endpoint
    );
    await saveState();
    json(res, 200, { ok: true, count: state.subscriptions.length });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/state') {
    const body = await readJson(req);
    const constitution = body.constitution as
      | {
          name?: string;
          version?: number;
          rules?: Rule[];
          commitments?: Commitments;
        }
      | undefined;
    if (!constitution || !Array.isArray(constitution.rules)) {
      json(res, 400, { error: 'constitution.rules is required' });
      return;
    }
    state.context = {
      accountId: String(body.accountId ?? ''),
      currency: String(body.currency ?? 'USD'),
      timezone: String(body.timezone ?? 'UTC'),
      constitutionName: String(constitution.name ?? 'Trading Constitution'),
      constitutionVersion: Number(constitution.version ?? 1),
      rules: constitution.rules,
      commitments: constitution.commitments,
    };
    await saveState();
    console.log(
      `[alerts] context set: ${state.context.constitutionName} v${state.context.constitutionVersion} · ${state.context.rules.length} rules`
    );
    json(res, 200, { ok: true });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/test') {
    const sent = await sendPush(
      'PaceGuard · Background alerts active',
      'This arrived from the local monitor, not the open tab.',
      'paceguard-background-test'
    );
    json(res, 200, { ok: true, sent, subscriptions: state.subscriptions.length });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/check') {
    const summary = await runOnce();
    json(res, 200, { ok: true, ...summary });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/preview') {
    json(res, 200, {
      context: state.context,
      lastCheckedAt: state.lastCheckedAt,
      events: state.lastEvents,
    });
    return;
  }

  json(res, 404, { error: 'Not found' });
}

/* ------------------------------------------------------------------ start */

async function main(): Promise<void> {
  await loadState();
  const vapid = await loadVapid();
  setVapidDetails(
    process.env.VAPID_SUBJECT ?? 'mailto:alerts@paceguard.local',
    vapid.publicKey,
    vapid.privateKey
  );

  console.log(`[alerts] engine ${ENGINE_VERSION} · data ${DATA_DIR}`);
  console.log(
    `[alerts] mode: ${fixture ? 'fixture' : TOKEN ? 'Deriv demo' : 'no token'}${
      dryRun ? ' · dry run' : ''
    }`
  );
  if (tokenFromVite) {
    console.log('[alerts] using VITE_DERIV_DEMO_TOKEN locally (demo only)');
  }

  if (once) {
    const summary = await runOnce();
    console.log('[alerts] once:', summary);
    return;
  }

  const server = createServer((req, res) => {
    void handle(req, res, vapid.publicKey).catch((error) => {
      console.error(
        '[alerts] request failed:',
        error instanceof Error ? error.message : error
      );
      if (!res.headersSent) json(res, 500, { error: 'Internal error' });
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(`[alerts] listening on http://${HOST}:${PORT}`);
    console.log(
      `[alerts] web: set VITE_ALERT_API_URL=http://${HOST}:${PORT} if you change the port`
    );
    if (!TOKEN && !fixture) {
      console.log(
        '[alerts] add DERIV_DEMO_TOKEN=... to the root .env to monitor a Deriv demo account'
      );
    }
  });

  setTimeout(() => void runOnce(), 1200);
  const timer = setInterval(() => void runOnce(), INTERVAL_MS);

  const shutdown = () => {
    clearInterval(timer);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void main().catch((error) => {
  console.error(
    '[alerts] failed to start:',
    error instanceof Error ? error.message : error
  );
  process.exit(1);
});
