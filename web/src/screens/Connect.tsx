import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CloudDownload,
  FileUp,
  FlaskConical,
  Link2,
  Play,
  Radio,
  RefreshCw,
  Unplug,
} from 'lucide-react';
import {
  Badge,
  Body,
  Button,
  Card,
  Chip,
  Divider,
  Eyebrow,
  Field,
  H3,
  Input,
  PageHeader,
  Row,
  Small,
  TextArea,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
import { SCENARIOS } from '../core/simulator';
import {
  fetchDerivDemoTrades,
  loadDerivCredentials,
  saveDerivToken,
} from '../core/lib/deriv';
import { parseMt5History } from '../core/lib/mt5';
import { fetchAlpacaPaperSnapshot } from '../core/lib/alpaca';
import { accountProviderLabel } from '../core/lib/accountLabel';
import {
  startMt5BridgeStream,
  stopMt5BridgeStream,
  isMt5BridgeStreamActive,
  type Mt5BridgeState,
} from '../core/lib/mt5Bridge';
import { useStore } from '../core/store/useStore';
import { fmtDateTime, money } from '../core/lib/format';

export default function Connect() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const runScenario = useStore((x) => x.runScenario);
  const loadDerivTrades = useStore((x) => x.loadDerivTrades);
  const disconnectDeriv = useStore((x) => x.disconnectDeriv);
  const clearActivity = useStore((x) => x.clearActivity);
  const resetDemo = useStore((x) => x.resetDemo);
  const derivLive = useStore((x) => x.derivLive);
  const startDerivLive = useStore((x) => x.startDerivLive);
  const stopDerivLive = useStore((x) => x.stopDerivLive);
  const ingestDerivTrades = useStore((x) => x.ingestDerivTrades);
  const startAlpacaLive = useStore((x) => x.startAlpacaLive);

  const [token, setToken] = useState('');
  const [appId, setAppId] = useState('');
  const [busy, setBusy] = useState(false);
  const [derivError, setDerivError] = useState('');
  const [providerChoice, setProviderChoice] = useState<'deriv' | 'alpaca'>(() =>
    import.meta.env.DEV && s.deriv?.platform === 'alpaca' ? 'alpaca' : 'deriv'
  );
  const [alpacaKey, setAlpacaKey] = useState('');
  const [alpacaSecret, setAlpacaSecret] = useState('');
  const [alpacaError, setAlpacaError] = useState('');

  const [mt5Text, setMt5Text] = useState('');
  const [mt5Error, setMt5Error] = useState('');
  const [mt5MonitorOn, setMt5MonitorOn] = useState(isMt5BridgeStreamActive);
  const [mt5BridgeState, setMt5BridgeState] = useState<Mt5BridgeState | null>(null);
  const [mt5LiveError, setMt5LiveError] = useState('');

  useEffect(() => {
    if (!mt5MonitorOn) {
      stopMt5BridgeStream();
      return;
    }
    startMt5BridgeStream(
      (result) => {
        setMt5BridgeState(result);
        setMt5LiveError('');
        if (!result.account) return;
        const account = {
          accountId: result.account.accountId,
          currency: result.account.currency,
          balance: result.account.balance,
          lastSyncedAt: result.lastSeenAt || new Date().toISOString(),
          isVirtual: true,
          platform: 'mt5' as const,
        };
        const stored = useStore.getState().state.deriv;
        if (!stored) loadDerivTrades(account, []);
        else if (stored.platform !== 'mt5' || stored.accountId !== account.accountId) {
          setMt5LiveError('Disconnect the currently selected account before switching to this MT5 account.');
          setMt5MonitorOn(false);
        }
      },
      (error) => setMt5LiveError(error.message),
      (result) => {
        if (!result.account) return;
        const account = {
          accountId: result.account.accountId,
          currency: result.account.currency,
          balance: result.account.balance,
          lastSyncedAt: result.lastSeenAt || new Date().toISOString(),
          isVirtual: true,
          platform: 'mt5' as const,
        };
        const stored = useStore.getState().state.deriv;
        if (stored?.platform === 'mt5' && stored.accountId === account.accountId) {
          ingestDerivTrades(account, result.trades);
        }
      },
    );
  }, [mt5MonitorOn, loadDerivTrades, ingestDerivTrades]);

  useEffect(() => {
    void loadDerivCredentials().then(({ token: savedToken, appId: savedAppId }) => {
      const devToken = import.meta.env.DEV
        ? import.meta.env.VITE_DERIV_DEMO_TOKEN ||
          import.meta.env.EXPO_PUBLIC_DERIV_DEMO_TOKEN
        : '';
      const devAppId = import.meta.env.DEV
        ? import.meta.env.VITE_DERIV_DEMO_APP_ID ||
          import.meta.env.EXPO_PUBLIC_DERIV_DEMO_APP_ID
        : '';
      const t = savedToken || devToken;
      const a = savedAppId || devAppId;
      if (t) setToken(t);
      if (a) setAppId(a);
    });
  }, []);

  const load = (name: 'escalation' | 'calm') => {
    stopMt5BridgeStream();
    setMt5MonitorOn(false);
    const sim = runScenario(name);
    if (sim) {
      toast(`${SCENARIOS[name].label} loaded — ${sim.current.length} current trades.`);
      navigate('/home');
    }
  };

  const connectDeriv = async () => {
    const activeToken = token.trim();
    const activeAppId = appId.trim();
    if (!activeToken) {
      setDerivError('Paste your Personal Access Token (or OAuth token) from developers.deriv.com.');
      return;
    }
    setBusy(true);
    setDerivError('');
    try {
      const res = await fetchDerivDemoTrades(activeToken, activeAppId || undefined);
      await saveDerivToken(activeToken, activeAppId || undefined);
      loadDerivTrades(res.account, res.trades);
      toast(
        `Synced ${res.trades.length} trade${res.trades.length === 1 ? '' : 's'} from ${res.account.accountId}.`
      );
      navigate('/home');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not reach Deriv from the browser.';
      setDerivError(
        `${message} Deriv's REST API may block browser requests (CORS). Use the MT5 report import below instead.`
      );
    } finally {
      setBusy(false);
    }
  };

  const connectAlpaca = async () => {
    const key = alpacaKey.trim();
    const secret = alpacaSecret.trim();
    if (!key || !secret) {
      setAlpacaError('Enter your Alpaca Paper API key and secret.');
      return;
    }
    setBusy(true);
    setAlpacaError('');
    try {
      const snapshot = await fetchAlpacaPaperSnapshot(key, secret);
      loadDerivTrades(snapshot.account, snapshot.trades);
      startAlpacaLive(key, secret);
      setAlpacaKey('');
      setAlpacaSecret('');
      toast(`Connected to Alpaca Paper · ${snapshot.trades.length} closed trades from ${snapshot.fillCount} fills.`);
      navigate('/home');
    } catch (error) {
      setAlpacaError(error instanceof Error ? error.message : 'Could not connect to Alpaca Paper.');
    } finally {
      setBusy(false);
    }
  };

  const importMt5 = () => {
    if (!mt5Text.trim()) {
      setMt5Error('Paste a Deriv MT5 trade history report first.');
      return;
    }
    try {
      stopMt5BridgeStream();
      setMt5MonitorOn(false);
      const parsed = parseMt5History(mt5Text);
      if (!parsed.trades.length) {
        setMt5Error(
          'No closed positions found. Paste the Positions rows from your MT5 Trade History Report (or select rows in the History tab and copy).'
        );
        return;
      }
      setMt5Error('');
      loadDerivTrades(parsed.account, parsed.trades);
      toast(
        `${parsed.trades.length} MT5 Demo trades imported` +
          (parsed.computedProfit ? ' · profit worked out from prices' : '')
      );
      setMt5Text('');
      navigate('/demo');
    } catch {
      setMt5Error('That report could not be parsed.');
    }
  };

  const current = s.deriv;
  const sourceLabel =
    s.simulator.scenario === 'escalation'
      ? 'Post-loss escalation (simulated)'
      : s.simulator.scenario === 'calm'
        ? 'Calm session (simulated)'
        : current
          ? `${accountProviderLabel(current)} · ${current.accountId}` +
            (current.platform !== 'mt5' ? ` (${money(current.balance, current.currency)})` : '')
          : 'No data loaded';
  const liveOn =
    derivLive.status === 'live' ||
    derivLive.status === 'connecting' ||
    derivLive.status === 'reconnecting';
  const liveLabel =
    derivLive.status === 'live'
      ? 'Live sync'
      : derivLive.status === 'connecting'
        ? 'Connecting live…'
        : derivLive.status === 'reconnecting'
          ? 'Reconnecting live…'
          : derivLive.status === 'error'
            ? 'Live sync error'
            : 'Live sync off';
  const liveTone =
    derivLive.status === 'live'
      ? 'live'
      : derivLive.status === 'error'
        ? 'warn'
        : 'neutral';
  const isOptionsAccount = Boolean(current && (current.platform === 'options' || !current.platform));
  const isAlpacaAccount = current?.platform === 'alpaca';

  return (
    <div>
      <PageHeader
        title="Connect"
        subtitle="Bring in labelled scenarios or your own demo history."
        right={s.trades.length ? <Badge label={`${s.trades.length} trades`} tone="ok" /> : undefined}
      />

      <Card hero>
        <Eyebrow>Current data source</Eyebrow>
        <H3 className="mt-1">{sourceLabel}</H3>
        <Row className="mt-2">
          <Chip label={s.trades.length ? `${s.trades.length} trades` : 'empty'} />
          <Chip label="Simulated and synced data are always labelled" />
          {current && (isOptionsAccount || isAlpacaAccount) ? (
            <Badge
              label={liveLabel}
              tone={liveTone}
              dot={derivLive.status === 'live'}
            />
          ) : null}
        </Row>
        <Tiny className="mt-2">
          {current?.lastSyncedAt
            ? `Last synced ${fmtDateTime(current.lastSyncedAt)}`
            : 'PaceGuard never trades, executes or moves money.'}
          {current && (isOptionsAccount || isAlpacaAccount) ? ` · ${liveLabel}` : ''}
          {derivLive.status === 'error' && derivLive.detail
            ? ` · ${derivLive.detail}`
            : ''}
        </Tiny>
        <Row className="mt-3.5">
          {isOptionsAccount ? (
            <Button
              icon={RefreshCw}
              disabled={busy}
              onClick={() => void connectDeriv()}
            >
              {busy ? 'Refreshing…' : 'Refresh trades'}
            </Button>
          ) : null}
          {isOptionsAccount ? (
            <Button
              icon={Radio}
              variant="secondary"
              disabled={busy}
              onClick={() => {
                if (liveOn) {
                  stopDerivLive();
                  toast('Live sync paused. Use Refresh trades to update.');
                } else {
                  void startDerivLive();
                }
              }}
            >
              {liveOn ? 'Pause live sync' : 'Start live sync'}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            icon={Play}
            onClick={() => navigate('/demo')}
          >
            Watch a live session
          </Button>
          {current ? (
            <Button
              variant="danger"
              icon={Unplug}
              disabled={busy}
              onClick={() => {
                stopMt5BridgeStream();
                setMt5MonitorOn(false);
                void disconnectDeriv().then(() => {
                  setToken('');
                  setAppId('');
                  toast('Account disconnected.');
                });
              }}
            >
              Disconnect
            </Button>
          ) : null}
          <Button
            variant="ghost"
            onClick={() => {
              if (!s.trades.length) return;
              if (!window.confirm('Clear all loaded activity? Your Constitution is kept.')) return;
              clearActivity();
              toast('Activity cleared.');
            }}
          >
            Clear activity
          </Button>
        </Row>
      </Card>

      <section className="mt-6">
        <Eyebrow>Sample scenarios</Eyebrow>
        <Small className="mt-1">
          Deterministic, labelled sessions generated on-device. Best for the demo.
        </Small>
        <div className="mt-2.5 space-y-2">
          {(['escalation', 'calm'] as const).map((name) => (
            <Card key={name} className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-panel3">
                <FlaskConical className="h-4 w-4 text-olive" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-bold text-ink">{SCENARIOS[name].label}</div>
                <Small className="mt-0.5">{SCENARIOS[name].description}</Small>
              </div>
              <Button size="sm" variant="secondary" onClick={() => load(name)}>
                Load
              </Button>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <Eyebrow>Choose a trading source</Eyebrow>
        <Small className="mt-1">Use either your Deriv demo data or an Alpaca paper account with the same PaceGuard rules.</Small>
        <Row className="mt-2">
          <Button
            variant={providerChoice === 'deriv' ? 'primary' : 'secondary'}
            onClick={() => setProviderChoice('deriv')}
          >
            Deriv Demo / MT5
          </Button>
          {import.meta.env.DEV ? (
            <Button
              variant={providerChoice === 'alpaca' ? 'primary' : 'secondary'}
              onClick={() => setProviderChoice('alpaca')}
            >
              Alpaca Paper
            </Button>
          ) : null}
        </Row>
      </section>

      {providerChoice === 'deriv' ? (
        <>
      <section className="mt-6">
        <Eyebrow>Live Deriv MT5 demo</Eyebrow>
        <Small className="mt-1">
          Stream closed positions and account snapshots from the MT5 terminal on this computer.
          The read-only monitor never sends trading commands.
        </Small>
        <Tiny className="mt-1">
          Setup: run <code>npm run mt5:bridge</code>, copy its token into the EA inputs, and allow
          <code> http://127.0.0.1:4017</code> in MT5 WebRequest settings. Full steps: docs/mt5-live.md.
        </Tiny>
        <Card className="mt-2">
          <Row>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-bold text-ink">
                {mt5BridgeState?.connected
                  ? `Connected · ${mt5BridgeState.account?.server || 'Deriv MT5 Demo'}`
                  : mt5MonitorOn
                    ? 'Waiting for MT5 terminal…'
                    : 'Local MT5 bridge'}
              </div>
              <Small className="mt-0.5">
                {mt5BridgeState?.account
                  ? `${mt5BridgeState.account.accountId} · ${money(mt5BridgeState.account.balance, mt5BridgeState.account.currency)} balance · ${money(mt5BridgeState.account.equity, mt5BridgeState.account.currency)} equity · ${mt5BridgeState.account.openPositions.length} open positions`
                  : 'Run the bridge and attach the PaceGuard Monitor EA to a Deriv Demo MT5 chart.'}
              </Small>
            </div>
            <Badge
              label={mt5BridgeState?.connected ? 'Live' : mt5MonitorOn ? 'Waiting' : 'Off'}
              tone={mt5BridgeState?.connected ? 'live' : mt5MonitorOn ? 'warn' : 'neutral'}
              dot={Boolean(mt5BridgeState?.connected)}
            />
          </Row>
          {mt5BridgeState?.account?.openPositions.length ? (
            <div className="mt-3 space-y-1.5">
              {mt5BridgeState.account.openPositions.map((position, index) => (
                <Row key={`${position.symbol}-${index}`} className="rounded-lg bg-panel3 px-2.5 py-2">
                  <Small className="flex-1 font-semibold text-ink">{position.symbol} · {position.side.toUpperCase()}</Small>
                  <Tiny>{position.volume} lots</Tiny>
                  <Tiny className={position.floatingPnl < 0 ? 'text-danger' : 'text-olive'}>
                    {money(position.floatingPnl, mt5BridgeState.account?.currency || 'USD')}
                  </Tiny>
                </Row>
              ))}
            </div>
          ) : null}
          {import.meta.env.DEV ? (
            <Button
              className="mt-3"
              icon={mt5MonitorOn ? Radio : Link2}
              variant={mt5MonitorOn ? 'secondary' : 'primary'}
              onClick={() => {
                setMt5LiveError('');
                setMt5MonitorOn((value) => !value);
              }}
            >
              {mt5MonitorOn ? 'Stop monitoring' : 'Start monitoring'}
            </Button>
          ) : (
            <Tiny className="mt-3">Live MT5 monitoring is available when PaceGuard is running locally.</Tiny>
          )}
          {mt5LiveError ? (
            <div className="mt-2 rounded-lg border border-attention/35 bg-panel3 p-2.5 text-[12px] leading-4 text-attention">
              {mt5LiveError}
            </div>
          ) : null}
          <Tiny className="mt-2">
            Live behavioural alerts are calculated when a position closes. Account equity and open positions refresh while the EA is connected.
          </Tiny>
        </Card>
      </section>

      <section className="mt-6">
        <Eyebrow>Deriv demo account</Eyebrow>
        <Small className="mt-1">
          Read-only live sync of closed trades from a Deriv Demo account. New closed trades appear
          automatically while this page is open. Credentials are saved locally in this browser.
        </Small>
        <Card className="mt-2">
          <div className="space-y-3">
            <Field label="API token" hint="Create a read-only token in your Deriv API dashboard.">
              <Input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Deriv API token"
                autoComplete="off"
              />
            </Field>
            <Field label="App ID (optional)">
              <Input
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                placeholder="1089"
                inputMode="numeric"
              />
            </Field>
            <Button icon={Link2} onClick={connectDeriv} disabled={busy || !token.trim()}>
              {busy ? 'Connecting…' : 'Connect demo account'}
            </Button>
            {derivError ? (
              <div className="rounded-lg border border-attention/35 bg-panel3 p-2.5 text-[12px] leading-4 text-attention">
                {derivError}
              </div>
            ) : null}
          </div>
        </Card>
      </section>

      <section className="mt-6">
        <Eyebrow>Import MT5 report</Eyebrow>
        <Small className="mt-1">
          In Deriv MT5: History → right-click → Report → Trade History Report, then copy the text
          and paste it here. Best path in the browser.
        </Small>
        <Card className="mt-2">
          <TextArea
            value={mt5Text}
            onChange={(e) => {
              setMt5Text(e.target.value);
              if (mt5Error) setMt5Error('');
            }}
            placeholder="Paste the MT5 Trade History Report text here…"
            className="min-h-[140px] font-mono text-[12px]"
          />
          {mt5Error ? (
            <div className="mt-2 rounded-lg border border-danger/35 bg-panel3 p-2.5 text-[12px] leading-4 text-danger">
              {mt5Error}
            </div>
          ) : null}
          <Button className="mt-3" icon={FileUp} onClick={importMt5} disabled={!mt5Text.trim()}>
            Import report
          </Button>
          <Tiny className="mt-2">
            Only closed positions are read. Session boundaries use a 30-minute gap.
          </Tiny>
        </Card>
      </section>

        </>
      ) : (
        <section className="mt-6">
          <Eyebrow>Alpaca Paper Trading</Eyebrow>
          <Small className="mt-1">
            Connect a paper-only account. PaceGuard reads your filled orders, calculates closed-position P&amp;L, and applies the same Constitution rules used for Deriv.
          </Small>
          <Card className="mt-2">
            {current?.platform === 'alpaca' ? (
              <div className="mb-3 rounded-lg border border-line bg-panel2 p-3">
                <Row>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-bold text-ink">Alpaca Paper · {current.accountId.slice(0, 8)}</div>
                    <Small className="mt-0.5">
                      {money(current.balance, current.currency)} cash · {money(current.equity ?? current.balance, current.currency)} equity · {current.openPositionCount ?? 0} open positions
                    </Small>
                  </div>
                  <Badge label={derivLive.status === 'live' ? 'Syncing' : liveLabel} tone={liveTone} dot={derivLive.status === 'live'} />
                </Row>
              </div>
            ) : null}
            <div className="space-y-3">
              <Field label="Paper API key" hint="Use the key from Alpaca's Paper Trading dashboard.">
                <Input
                  value={alpacaKey}
                  onChange={(event) => setAlpacaKey(event.target.value)}
                  placeholder="Paper API key ID"
                  autoComplete="off"
                />
              </Field>
              <Field label="Paper API secret">
                <Input
                  type="password"
                  value={alpacaSecret}
                  onChange={(event) => setAlpacaSecret(event.target.value)}
                  placeholder="Paper API secret"
                  autoComplete="new-password"
                />
              </Field>
              <Button icon={Link2} onClick={() => void connectAlpaca()} disabled={busy || !alpacaKey.trim() || !alpacaSecret.trim()}>
                {busy ? 'Connecting…' : 'Connect Alpaca Paper'}
              </Button>
              {current?.platform === 'alpaca' && liveOn ? (
                <Button variant="secondary" icon={Radio} onClick={stopDerivLive}>
                  Stop paper sync
                </Button>
              ) : null}
              {alpacaError ? (
                <div className="rounded-lg border border-attention/35 bg-panel3 p-2.5 text-[12px] leading-4 text-attention">
                  {alpacaError}
                </div>
              ) : null}
              <Tiny>
                Paper-only endpoint. Credentials stay in memory, are never written to browser storage, and are cleared when the page reloads or you disconnect. This connector is available in the local development app.
              </Tiny>
            </div>
          </Card>
        </section>
      )}

      <Divider />

      <Card>
        <Eyebrow>Reset</Eyebrow>
        <Body className="mt-1">
          Start from a blank slate. Your profile and Constitution stay unless you delete all data
          from the Profile screen.
        </Body>
        <Row className="mt-3">
          <Button variant="secondary" icon={CloudDownload} onClick={() => navigate('/profile')}>
            Data & privacy
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              if (!window.confirm('Reset the demo to its initial state?')) return;
              stopMt5BridgeStream();
              setMt5MonitorOn(false);
              resetDemo();
              toast('Demo reset.');
            }}
          >
            Reset demo
          </Button>
        </Row>
      </Card>

      <Tiny className="mt-4 text-center">
        Demo accounts only. PaceGuard is observational software for traders and brokers, not a trading system.
      </Tiny>
    </div>
  );
}
