# Live Deriv MT5 Demo monitor

PaceGuard can receive read-only account snapshots and closed positions from a Deriv MT5 **demo** terminal. This uses an MQL5 Expert Advisor (EA) and a local Node bridge; it does not use the Deriv Options API or place, modify, or close trades.

## Requirements

- Node.js 20 or newer
- Deriv MT5 Demo terminal on the same Windows computer as PaceGuard
- PaceGuard web app running locally in Vite

## Start the app and bridge

Open two terminals in the repository folder:

```powershell
npm run dev
```

```powershell
npm run mt5:bridge
```

The bridge listens only on `127.0.0.1:4017` and prints a bearer token. Copy that token; do not share it. The bridge keeps its short live buffer in memory and does not save MT5 account data to disk.

## Install and attach the EA

1. In MT5, open **File → Open Data Folder**.
2. Copy `mt5/PaceGuardMonitor.mq5` into `MQL5/Experts/`.
3. Open the file in MetaEditor and compile it.
4. In MT5, open **Tools → Options → Expert Advisors** and allow WebRequest for `http://127.0.0.1:4017`.
5. Attach **PaceGuard Monitor** to a chart on the Deriv Demo account.
6. In EA inputs, paste the bridge token into `InpBridgeToken`. Keep the endpoint at `http://127.0.0.1:4017`.
7. In PaceGuard, open **Connect** and press **Start monitoring**.

The EA refuses to initialize unless MT5 reports the account as a demo account. A status label appears on its chart when posts are accepted. If the token or local bridge is wrong, MT5 shows a connection error in the Experts log.

## Data and timing

- Account ID, currency, server label, balance, equity, floating P&L, open positions, and MT5 deal events are sent to the local bridge.
- New closed positions are normalized and added to the existing PaceGuard session, where the deterministic engine evaluates the trader's enabled Constitution rules.
- In the current engine, closed-trade rules become available after a position closes. The Connect screen shows open-position and equity snapshots while that screen is open.
- The EA buffers deal events while the bridge is temporarily unavailable and retries them on the next timer tick.
- The bridge stores up to 2,500 recent closed positions in memory. Restarting it clears that temporary buffer; PaceGuard's already imported trades remain in browser storage.

## Safety boundary

The bridge binds to loopback (`127.0.0.1`), requires the startup token for EA posts, validates demo-account mode, and keeps the bearer token out of browser responses. The EA uses MT5 transaction/account/history APIs and `WebRequest`; it contains no order send, position close, or account-management calls.
