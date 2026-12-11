import { randomBytes, timingSafeEqual } from 'node:crypto';
import http from 'node:http';

const HOST = '127.0.0.1';
const PORT = Number(process.env.MT5_BRIDGE_PORT || 4017);
const TOKEN = process.env.MT5_BRIDGE_TOKEN || randomBytes(24).toString('hex');
const MAX_BODY = 256_000;
const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

let snapshot = null;
let lastSeenAt = null;
let nextSequence = 1;
const openDeals = new Map();
const closedTrades = [];

const json = (res, status, payload) => {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
};

function authorized(req) {
  const provided = req.headers.authorization || '';
  const expected = `Bearer ${TOKEN}`;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function asIso(seconds) {
  return new Date(Number(seconds) * 1000).toISOString();
}

function applySnapshot(body) {
  const accountId = String(body.account_id || '');
  const currency = String(body.currency || '');
  if (!/^\d{4,20}$/.test(accountId) || !/^[A-Z]{3}$/.test(currency)) {
    throw new Error('Invalid MT5 account metadata');
  }
  if (body.is_demo !== true) throw new Error('PaceGuard bridge accepts demo accounts only');
  if (snapshot && snapshot.accountId !== accountId) {
    openDeals.clear();
    closedTrades.length = 0;
    nextSequence = 1;
  }

  snapshot = {
    accountId,
    currency,
    server: String(body.server || 'Deriv MT5 Demo').slice(0, 80),
    balance: Number(body.balance) || 0,
    equity: Number(body.equity) || 0,
    openPositions: Array.isArray(body.open_positions)
      ? body.open_positions.slice(0, 100).map((p) => ({
          symbol: String(p.symbol || '').slice(0, 24),
          side: p.side === 'sell' ? 'sell' : 'buy',
          volume: Number(p.volume) || 0,
          floatingPnl: Number(p.profit) || 0,
          positionId: String(p.position_id || ''),
          openedAt: Number(p.time) || 0,
          openPrice: Number(p.open_price) || 0,
        }))
      : [],
  };
  lastSeenAt = new Date().toISOString();

  for (const position of snapshot.openPositions) {
    if (!/^\d+$/.test(position.positionId) || openDeals.has(position.positionId)) continue;
    openDeals.set(position.positionId, {
      ticket: '',
      positionId: position.positionId,
      time: position.openedAt,
      entry: 0,
      side: position.side,
      symbol: position.symbol,
      volume: position.volume,
      price: position.openPrice,
      profit: 0,
      commission: 0,
      swap: 0,
      fee: 0,
    });
  }

  for (const deal of Array.isArray(body.deals) ? body.deals.slice(0, 100) : []) {
    const ticket = String(deal.ticket || '');
    const positionId = String(deal.position_id || '');
    if (!/^\d+$/.test(ticket) || !/^\d+$/.test(positionId)) continue;
    const entry = Number(deal.entry);
    const side = deal.side === 'sell' ? 'sell' : 'buy';
    const record = {
      ticket,
      positionId,
      time: Number(deal.time),
      side,
      symbol: String(deal.symbol || '').slice(0, 24),
      volume: Number(deal.volume) || 0,
      price: Number(deal.price) || 0,
      profit: Number(deal.profit) || 0,
      commission: Number(deal.commission) || 0,
      swap: Number(deal.swap) || 0,
      fee: Number(deal.fee) || 0,
    };

    if (entry === 0) {
      openDeals.set(positionId, record);
      continue;
    }
    if (entry !== 1 && entry !== 2 && entry !== 3) continue;
    if (closedTrades.some((item) => item.ticket === ticket)) continue;

    const opened = openDeals.get(positionId);
    const pnl = record.profit + record.commission + record.swap + record.fee +
      (opened ? opened.commission + opened.fee : 0);
    const outcome = pnl > 0 ? 'win' : pnl < 0 ? 'loss' : 'break_even';
    const openedAt = opened ? asIso(opened.time) : asIso(record.time);
    const closedAt = asIso(record.time);
    const trade = {
      id: `mt5-${accountId}-${ticket}`,
      userId: accountId,
      accountId,
      sessionId: '',
      source: 'deriv',
      provider: 'deriv-mt5-demo-live',
      providerContractId: ticket,
      stake: opened?.volume || record.volume,
      payout: Math.max(0, (opened?.volume || record.volume) + pnl),
      profit: Math.round(pnl * 100) / 100,
      currency,
      outcome,
      openedAt,
      closedAt,
      receivedAt: lastSeenAt,
      simulated: false,
      raw: {
        symbol: record.symbol,
        side: opened?.side || record.side,
        openPrice: opened?.price ?? null,
        closePrice: record.price,
        volume: opened?.volume || record.volume,
        positionId,
        dealTicket: ticket,
      },
      sequence: nextSequence++,
    };
    closedTrades.push(trade);
    if (closedTrades.length > 2500) closedTrades.splice(0, closedTrades.length - 2500);
    if (entry !== 3) openDeals.delete(positionId);
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-max-age': '600',
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  if (req.method === 'GET' && url.pathname === '/health') {
    return json(res, 200, { ok: true, service: 'paceguard-mt5-bridge' });
  }
  if (req.method === 'GET' && url.pathname === '/state') {
    const after = Number(url.searchParams.get('after') || 0);
    const ageMs = lastSeenAt ? Date.now() - Date.parse(lastSeenAt) : Infinity;
    return json(res, 200, {
      connected: ageMs < 10_000,
      lastSeenAt,
      account: snapshot,
      trades: closedTrades.filter((trade) => trade.sequence > after),
      cursor: nextSequence - 1,
    });
  }
  if (req.method === 'POST' && url.pathname === '/snapshot') {
    if (!authorized(req)) return json(res, 401, { error: 'Invalid bridge token' });
    if (!String(req.headers['content-type'] || '').includes('application/json')) {
      return json(res, 415, { error: 'JSON required' });
    }
    try {
      const body = await readBody(req);
      applySnapshot(body);
      return json(res, 202, { ok: true, receivedAt: lastSeenAt });
    } catch (error) {
      return json(res, 400, { error: error instanceof Error ? error.message : 'Invalid payload' });
    }
  }
  return json(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(`PaceGuard MT5 bridge listening on http://${HOST}:${PORT}`);
  console.log(`Bridge token for the MT5 EA: ${TOKEN}`);
  console.log('Demo accounts only. This local bridge does not place or manage trades.');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
