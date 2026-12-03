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

  const [token, setToken] = useState('');
  const [appId, setAppId] = useState('');
  const [busy, setBusy] = useState(false);
  const [derivError, setDerivError] = useState('');

  const [mt5Text, setMt5Text] = useState('');
  const [mt5Error, setMt5Error] = useState('');

  useEffect(() => {
    void loadDerivCredentials().then(({ token: savedToken, appId: savedAppId }) => {
      const devToken =
        import.meta.env.VITE_DERIV_DEMO_TOKEN || import.meta.env.EXPO_PUBLIC_DERIV_DEMO_TOKEN;
      const devAppId =
        import.meta.env.VITE_DERIV_DEMO_APP_ID || import.meta.env.EXPO_PUBLIC_DERIV_DEMO_APP_ID;
      const t = savedToken || devToken;
      const a = savedAppId || devAppId;
      if (t) setToken(t);
      if (a) setAppId(a);
    });
  }, []);

  const load = (name: 'escalation' | 'calm') => {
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

  const importMt5 = () => {
    if (!mt5Text.trim()) {
      setMt5Error('Paste a Deriv MT5 trade history report first.');
      return;
    }
    try {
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
          ? `${current.platform === 'mt5' ? 'Deriv MT5' : 'Deriv'} demo · ${current.accountId}` +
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
          {current && current.platform !== 'mt5' ? (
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
          {current && current.platform !== 'mt5' ? ` · ${liveLabel}` : ''}
          {derivLive.status === 'error' && derivLive.detail
            ? ` · ${derivLive.detail}`
            : ''}
        </Tiny>
        <Row className="mt-3.5">
          {current && current.platform !== 'mt5' ? (
            <Button
              icon={RefreshCw}
              disabled={busy}
              onClick={() => void connectDeriv()}
            >
              {busy ? 'Refreshing…' : 'Refresh trades'}
            </Button>
          ) : null}
          {current && current.platform !== 'mt5' ? (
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
              resetDemo();
              toast('Demo reset.');
            }}
          >
            Reset demo
          </Button>
        </Row>
      </Card>

      <Tiny className="mt-4 text-center">
        Demo accounts only. PaceGuard is observational software, not a trading system.
      </Tiny>
    </div>
  );
}
