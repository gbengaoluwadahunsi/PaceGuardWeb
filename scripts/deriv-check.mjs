// Read-only check of the Deriv Demo sync. Usage: npm run deriv:check (reads .env)
const token = process.env.VITE_DERIV_DEMO_TOKEN ?? process.env.EXPO_PUBLIC_DERIV_DEMO_TOKEN;
const appId = process.env.VITE_DERIV_DEMO_APP_ID ?? process.env.EXPO_PUBLIC_DERIV_DEMO_APP_ID;
if (!token || !appId) { console.log('Set VITE_DERIV_DEMO_TOKEN and VITE_DERIV_DEMO_APP_ID in .env'); process.exit(1); }
const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Deriv-App-ID': appId };
const base = 'https://api.derivws.com';
const r1 = await fetch(base + '/trading/v1/options/accounts', { headers });
const j1 = await r1.json().catch(() => ({}));
console.log('accounts HTTP', r1.status);
const accounts = Array.isArray(j1) ? j1 : Array.isArray(j1.data) ? j1.data : [];
if (!accounts.length) { console.log('no accounts; keys:', Object.keys(j1), JSON.stringify(j1.errors ?? j1.error ?? '').slice(0, 300)); process.exit(0); }
for (const a of accounts) console.log('  account', a.account_id ?? a.id, a.account_type, a.currency, a.balance);
const demo = accounts.find((a) => String(a.account_type || '').toLowerCase() === 'demo') ?? accounts.find((a) => /^(DOT|VRTC)/i.test(String(a.account_id ?? a.id ?? '')));
if (!demo) { console.log('no demo account matched'); process.exit(0); }
const id = String(demo.account_id ?? demo.id);
const r2 = await fetch(`${base}/trading/v1/options/accounts/${encodeURIComponent(id)}/otp`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' } });
const j2 = await r2.json().catch(() => ({}));
const otp = j2.data?.otp ?? j2.otp; const url = j2.data?.url ?? j2.url ?? (otp ? `wss://api.derivws.com/trading/v1/options/ws/demo?otp=${encodeURIComponent(otp)}` : '');
console.log('otp HTTP', r2.status, url ? 'got websocket url' : 'NO url; keys: ' + Object.keys(j2) + ' ' + JSON.stringify(j2.errors ?? j2.error ?? '').slice(0, 300));
if (!url) process.exit(0);
const ws = new WebSocket(url);
const t = setTimeout(() => { console.log('websocket timed out'); process.exit(0); }, 15000);
ws.onopen = () => ws.send(JSON.stringify({ profit_table: 1, description: 1, limit: 100, offset: 0, sort: 'DESC', req_id: 1 }));
ws.onerror = (e) => { console.log('websocket error', e.message ?? ''); process.exit(0); };
ws.onmessage = (ev) => {
  const m = JSON.parse(String(ev.data));
  if (m.error) { console.log('api error:', m.error.code, m.error.message); clearTimeout(t); ws.close(); process.exit(0); }
  if (!m.profit_table) return;
  const tx = (m.profit_table.transactions ?? []).filter((x) => x.purchase_time && x.sell_time).sort((a, b) => a.purchase_time - b.purchase_time);
  console.log('closed trades returned:', tx.length, '(count field:', m.profit_table.count, ')');
  let sessions = [], cur = [];
  for (const x of tx) { if (cur.length && x.purchase_time - cur[cur.length - 1].purchase_time > 1800) { sessions.push(cur); cur = []; } cur.push(x); }
  if (cur.length) sessions.push(cur);
  for (const s of sessions) {
    const net = s.reduce((n, x) => n + (Number(x.sell_price) - Number(x.buy_price)), 0);
    const maxStake = Math.max(...s.map((x) => Number(x.buy_price)));
    console.log(`  session ${new Date(s[0].purchase_time * 1000).toISOString().slice(0, 16)} → ${new Date(s[s.length - 1].purchase_time * 1000).toISOString().slice(11, 16)}  trades ${s.length}  net ${net.toFixed(2)}  max stake ${maxStake}`);
  }
  if (tx[0]) console.log('  sample fields:', Object.keys(tx[0]).join(','));
  clearTimeout(t); ws.close(); process.exit(0);
};
