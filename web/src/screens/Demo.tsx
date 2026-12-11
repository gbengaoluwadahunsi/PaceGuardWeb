import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Fingerprint,
  Flag,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { PausePath } from '../components/charts';
import {
  Badge,
  Body,
  Button,
  Card,
  Eyebrow,
  H1,
  H3,
  Mono,
  RowBetween,
  Small,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
import { ENGINE_VERSION } from '../core/engine';
import { DEFAULT_COMMITMENTS } from '../core/data/constitution';
import { SEED } from '../core/simulator';
import {
  buildReplay,
  buildTradesReplay,
  fingerprint,
  pauseWhatIf,
  type ReplayScenario,
} from '../core/replay';
import {
  getActiveConstitution,
  getLatestSessionId,
  useStore,
} from '../core/store/useStore';
import { money, ruleLabel } from '../core/lib/format';
import {
  getDesktopPermission,
  requestDesktopPermission,
  sendDesktopNotification,
  type DesktopPermission,
} from '../core/lib/desktopNotify';
import { cn } from '../lib/cn';
import type { Evaluation } from '../core/types';

type ScenarioName = ReplayScenario | 'deriv';
const STEP_MS = { '1x': 1300, '2x': 650 } as const;

function evidenceLine(e: Evaluation): string {
  const ev = e.evidence[0];
  if (!ev) return e.message ?? '';
  const unit = ev.unit ? ` ${ev.unit}` : '';
  const cmp = ev.comparisonValue != null ? ` vs ${ev.comparisonValue}${unit}` : '';
  return `${ev.metric}: ${ev.observedValue}${unit}${cmp}`;
}

function Gauge({
  label,
  value,
  limit,
  display,
  limitLabel,
}: {
  label: string;
  value: number;
  limit: number;
  display: string;
  limitLabel: string;
}) {
  const ratio = limit > 0 ? value / limit : 0;
  const over = ratio >= 1 && value > 0;
  const warn = !over && ratio >= 0.7;
  const fill = Math.min(ratio, 1.35) / 1.35;
  const barColor = over ? 'bg-danger' : warn ? 'bg-warn' : 'bg-olive';

  return (
    <div
      className={cn(
        'rounded-lg border p-3.5 transition duration-200',
        over
          ? 'border-danger/35 bg-danger/[0.05]'
          : 'border-line bg-panel2/80'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-muted">{label}</span>
        <span
          className={cn(
            'rounded-[3px] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] tabular-nums',
            over
              ? 'bg-danger/15 text-danger'
              : 'bg-panel3 text-muted'
          )}
        >
          {over ? `Crossed · ${limitLabel}` : `Limit ${limitLabel}`}
        </span>
      </div>
      <div
        className={cn(
          'mt-1.5 font-display text-[1.6rem] font-semibold leading-none tracking-[-0.01em] tabular-nums',
          over ? 'text-danger' : warn ? 'text-warn' : 'text-ink'
        )}
      >
        {display}
      </div>
      <div className="relative mt-3 h-[5px] overflow-hidden rounded-[1px] bg-panel3">
        <div
          className={cn('h-full rounded-[1px] transition-all duration-300 ease-out', barColor)}
          style={{ width: `${fill * 100}%` }}
        />
        <div
          className="absolute inset-y-0 w-[2px] bg-ink/45"
          style={{ left: `${(1 / 1.35) * 100}%` }}
          title={`Limit: ${limitLabel}`}
        />
      </div>
    </div>
  );
}

export default function Demo() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const activate = useStore((x) => x.activateConstitution);
  const runScenario = useStore((x) => x.runScenario);

  const active = getActiveConstitution(s);
  const commitments = active?.commitments ?? DEFAULT_COMMITMENTS;

  const derivSessionId = s.deriv ? getLatestSessionId(s) : null;
  const hasDeriv = Boolean(s.deriv && derivSessionId && s.trades.length);
  const [scenario, setScenario] = useState<ScenarioName>(hasDeriv ? 'deriv' : 'escalation');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const isDeriv = scenario === 'deriv' && hasDeriv;
  const currency = isDeriv ? s.deriv!.currency || 'USD' : 'USD';
  const isMt5 = isDeriv && s.deriv!.platform === 'mt5';
  const accountLabel = s.deriv?.platform === 'mt5' ? 'Deriv MT5 Demo' : 'Deriv Demo';
  const cash = (n: number) => money(n, currency);
  const stakeText = (n: number) => (isMt5 ? `${n.toFixed(2)} lots` : cash(n));

  const [speed, setSpeed] = useState<keyof typeof STEP_MS>('1x');
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [notifyPerm, setNotifyPerm] = useState<DesktopPermission>(() => getDesktopPermission());
  const prevStepRef = useRef(0);

  const { historyCount, frames, watched } = useMemo(() => {
    if (isDeriv) {
      const r = buildTradesReplay(
        s.trades,
        derivSessionId!,
        commitments,
        currency,
        isMt5 ? 'lots' : undefined,
        s.profile.timezone || 'UTC'
      );
      return { historyCount: r.history.length, frames: r.frames, watched: r.watched };
    }
    const r = buildReplay(scenario === 'calm' ? 'calm' : 'escalation', commitments);
    return { historyCount: r.scenario.history.length, frames: r.frames, watched: r.watched };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario, isDeriv, isMt5, s.trades, derivSessionId, currency, s.profile.timezone, JSON.stringify(commitments)]);

  const total = frames.length;
  const frame = step > 0 ? frames[step - 1] : null;
  const done = step >= total;

  useEffect(() => {
    if (!running) return;
    if (done) {
      setRunning(false);
      return;
    }
    const id = window.setTimeout(() => setStep((n) => n + 1), STEP_MS[speed]);
    return () => window.clearTimeout(id);
  }, [running, step, speed, done]);

  const revealAlert = () => {
    window.setTimeout(() => {
      document
        .getElementById('demo-alert')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  };

  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = step;
    if (!running || step !== prev + 1) return;
    const fr = frames[step - 1];
    if (!fr?.crossed.length || !s.settings.notifications) return;
    const names = fr.crossed.map((e) => ruleLabel(e.ruleId)).join(', ');
    const net = cash(fr.result.features.netProfit);
    sendDesktopNotification({
      title:
        fr.crossed.length > 1
          ? `PaceGuard · ${fr.crossed.length} commitments crossed (Trade ${step})`
          : `PaceGuard · ${ruleLabel(fr.crossed[0].ruleId)} (Trade ${step})`,
      body: `${names} · Session ${net}. Click to inspect or pause.`,
      tag: `paceguard-demo-${scenario}-${step}`,
      onClick: () => {
        setRunning(false);
        navigate('/demo');
        revealAlert();
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, running]);

  const enableAlerts = async () => {
    const next = await requestDesktopPermission();
    setNotifyPerm(next);
    if (next === 'granted') {
      sendDesktopNotification({
        title: 'PaceGuard desktop alerts active',
        body: 'Alerts will appear over MT5, Deriv, or any active window when a guardrail crosses.',
        tag: 'paceguard-demo-ready',
      });
      toast('Desktop alerts enabled.');
    } else if (next === 'denied') {
      toast('Browser blocked notifications — enable them in site permissions.');
    }
  };

  const reset = (next?: ScenarioName) => {
    setRunning(false);
    setStep(0);
    setConfirmReplace(false);
    if (next) setScenario(next);
  };

  const alertFrame = done
    ? frames.find((f) => f.crossed.length > 0)
    : frames
        .slice(0, step)
        .reverse()
        .find((f) => f.crossed.length > 0);
  const alertStep = alertFrame ? frames.indexOf(alertFrame) + 1 : 0;

  const crossedAt = new Map<string, { step: number; e: Evaluation }>();
  frames.slice(0, step).forEach((fr, i) =>
    fr.crossed.forEach((e) => crossedAt.set(e.ruleId, { step: i + 1, e }))
  );

  const f = frame?.result.features;
  const shown = frames.slice(0, step);
  const deepestLoss = Math.max(0, ...shown.map((x) => -x.result.features.netProfit));
  const longestStreak = f ? f.maxLossStreak : 0;
  const largestStake = f ? f.stakeMax : 0;
  const firstFlag = frames.findIndex((x) => x.crossed.length > 0);
  const lowest = Math.min(0, ...frames.map((x) => x.result.features.netProfit));
  const whatIf = useMemo(() => pauseWhatIf(frames), [frames]);

  const recent = frames.slice(Math.max(0, step - 6), step).reverse();

  const openEvidence = () => {
    if (!getActiveConstitution(useStore.getState().state)) {
      activate({
        name: 'Trading Constitution',
        intent:
          'Keep every trade inside my own stake and daily loss limits, and pause after a loss streak.',
        commitments,
      });
    }
    if (!isDeriv) {
      if (hasDeriv && !confirmReplace) {
        setConfirmReplace(true);
        return;
      }
      runScenario(scenario === 'calm' ? 'calm' : 'escalation');
    } else {
      useStore.getState().reanalyze();
    }
    const next = useStore.getState().state;
    const target =
      next.events.find((e) => e.ruleId === 'daily_loss_limit') ??
      next.events.find((e) => e.ruleId === 'max_stake') ??
      next.events[0];
    if (target?.id) navigate(`/event/${target.id}`);
    else {
      toast(
        isDeriv
          ? 'No commitments crossed in this session.'
          : 'Session saved — no commitments were crossed.'
      );
      navigate('/home');
    }
  };

  const toggleOptions: Array<readonly [ScenarioName, string]> = [
    ...(hasDeriv ? ([['deriv', `My ${accountLabel}`]] as const) : []),
    ['escalation', hasDeriv ? 'Escalation' : 'Post-loss escalation'],
    ['calm', hasDeriv ? 'Calm' : 'Calm session'],
  ];

  return (
    <div>
      {/* Compact stage header + segmented scenario switcher */}
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Eyebrow>Live session replay</Eyebrow>
            {isDeriv ? (
              <Badge label={`${accountLabel} · ${s.deriv!.accountId}`} tone="live" dot />
            ) : (
              <>
                <Badge label="Simulated data" tone="sim" dot />
                {!hasDeriv ? (
                  <button
                    type="button"
                    onClick={() => navigate('/connect')}
                    className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-olive transition hover:underline"
                  >
                    Connect Deriv Demo
                    <ArrowRight className="h-3 w-3" />
                  </button>
                ) : null}
              </>
            )}
          </div>
          <H1 className="mt-1.5 text-[1.65rem] sm:text-[1.9rem]">Watch PaceGuard watch.</H1>
          <Small className="mt-1">
            {isDeriv
              ? `Your latest ${accountLabel} session checked trade by trade against your Constitution.`
              : 'Seeded Deriv-style session streamed trade by trade through the deterministic engine.'}{' '}
            Read-only: never places or blocks trades.
          </Small>
        </div>

        <div
          className="inline-flex shrink-0 self-start rounded-xl border border-line bg-panel3/80 p-1 md:self-auto"
          role="tablist"
          aria-label="Replay scenario"
        >
          {toggleOptions.map(([value, label]) => {
            const on = scenario === value;
            return (
              <button
                key={value}
                role="tab"
                aria-selected={on}
                onClick={() => reset(value)}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition duration-150',
                  on
                    ? 'bg-panel text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                    : 'text-muted hover:text-ink'
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2-column desktop stage layout: zero-scroll live demo cockpit */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left column: Session Cockpit, Gauges, Alert, What-If */}
        <div className="space-y-4 lg:col-span-7">
          <Card hero>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
              <div>
                <Eyebrow>Session progress</Eyebrow>
                <div className="mt-1 flex items-baseline gap-1.5 font-display text-[1.9rem] font-semibold leading-none tracking-[-0.01em] tabular-nums text-ink">
                  <span>Trade {step}</span>
                  <span className="text-base font-medium text-muted">/ {total}</span>
                </div>
                <Tiny className="mt-1.5">
                  Baseline: {historyCount} earlier trades · {f ? `${Math.round(f.sessionDurationMinutes)}m elapsed` : 'ready'}
                </Tiny>
              </div>

              <div className="text-right">
                <Eyebrow>Net result</Eyebrow>
                <div
                  className={cn(
                    'mt-1 font-display text-[1.9rem] font-semibold leading-none tracking-[-0.01em] tabular-nums',
                    f && f.netProfit < 0 ? 'text-danger' : 'text-ok'
                  )}
                >
                  {cash(f?.netProfit ?? 0)}
                </div>
                <Tiny className="mt-1.5">
                  {crossedAt.size === 0
                    ? 'Within limits'
                    : `${crossedAt.size} commitment${crossedAt.size === 1 ? '' : 's'} crossed`}
                </Tiny>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Gauge
                label="Deepest loss so far"
                value={deepestLoss}
                limit={commitments.dailyLossLimit}
                display={cash(-deepestLoss)}
                limitLabel={cash(-commitments.dailyLossLimit)}
              />
              <Gauge
                label={isMt5 ? 'Largest volume' : 'Largest stake'}
                value={largestStake}
                limit={commitments.maxStake}
                display={stakeText(largestStake)}
                limitLabel={stakeText(commitments.maxStake)}
              />
              <Gauge
                label="Longest loss streak"
                value={longestStreak}
                limit={commitments.lossStreak}
                display={String(longestStreak)}
                limitLabel={`${commitments.lossStreak} losses`}
              />
              <Gauge
                label="Trades in last hour"
                value={f?.tradesLastHour ?? 0}
                limit={commitments.maxTradesPerHour}
                display={String(f?.tradesLastHour ?? 0)}
                limitLabel={`${commitments.maxTradesPerHour}/hr`}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {done ? (
                  <Button icon={RefreshCw} onClick={() => reset()}>
                    Replay
                  </Button>
                ) : (
                  <Button
                    icon={running ? Pause : Play}
                    onClick={() => setRunning(!running)}
                  >
                    {running ? 'Pause' : step ? 'Resume' : 'Start session'}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSpeed(speed === '1x' ? '2x' : '1x')}
                >
                  {speed === '1x' ? '1× speed' : '2× speed'}
                </Button>
                {notifyPerm !== 'unsupported' ? (
                  notifyPerm === 'granted' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-[3px] bg-ok/12 px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.08em] text-ok">
                      <Bell className="h-3.5 w-3.5" />
                      Desktop alerts on
                    </span>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Bell}
                      onClick={() => void enableAlerts()}
                    >
                      Enable desktop alerts
                    </Button>
                  )
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                {!done ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={SkipForward}
                    onClick={() => {
                      setRunning(false);
                      setStep(total);
                    }}
                  >
                    Skip to end
                  </Button>
                ) : null}
                {step > 0 && !done ? (
                  <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => reset()}>
                    Restart
                  </Button>
                ) : null}
              </div>
            </div>
          </Card>

          {alertFrame ? (
            <Card
              id="demo-alert"
              className="border-l-[3px] border-l-danger bg-danger/[0.04]"
            >
              <RowBetween>
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-[18px] w-[18px] text-danger" />
                  <H3 className="text-base">
                    {alertFrame.crossed.length > 1
                      ? `${alertFrame.crossed.length} commitments crossed`
                      : 'Commitment crossed'}
                  </H3>
                </div>
                <Badge label={`Trade ${alertStep}`} tone="elevated" />
              </RowBetween>
              <div className="mt-2.5 space-y-2">
                {alertFrame.crossed.map((e) => (
                  <div key={e.ruleId} className="rounded-lg bg-panel/80 px-3 py-2">
                    <div className="text-[13px] font-bold text-ink">{ruleLabel(e.ruleId)}</div>
                    <Small className="text-[12px]">{evidenceLine(e)}</Small>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {done ? (
            <Card>
              <RowBetween>
                <Eyebrow>Session summary</Eyebrow>
                <Badge
                  label={firstFlag >= 0 ? `${crossedAt.size} / ${watched.length} crossed` : 'All held'}
                  tone={firstFlag >= 0 ? 'elevated' : 'ok'}
                  dot
                />
              </RowBetween>
              {firstFlag >= 0 ? (
                <>
                  <H3 className="mt-1.5">
                    First warning came at trade {firstFlag + 1}.
                  </H3>
                  <Body className="mt-1">
                    When trade {firstFlag + 1} crossed, the session stood at{' '}
                    <span className="font-semibold tabular-nums text-ink">
                      {cash(frames[firstFlag].result.features.netProfit)}
                    </span>
                    . Continuing pushed the session to{' '}
                    <span className="font-semibold tabular-nums text-danger">
                      {cash(lowest)}
                    </span>{' '}
                    at its lowest.
                  </Body>
                </>
              ) : (
                <>
                  <H3 className="mt-1.5">
                    {total ? 'No commitments crossed.' : 'No closed trades in this session yet.'}
                  </H3>
                  <Body className="mt-1">
                    {!total
                      ? 'Close a few trades on your Deriv Demo account, then sync again from Connect.'
                      : isDeriv
                        ? 'This session stayed inside every commitment in your Constitution.'
                        : 'A steady session stays quiet: no flags, no false alarms.'}
                  </Body>
                </>
              )}

              {total ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button
                    variant={confirmReplace ? 'danger' : 'primary'}
                    icon={ArrowRight}
                    onClick={openEvidence}
                  >
                    {confirmReplace
                      ? 'Replace my synced Deriv Demo trades?'
                      : firstFlag >= 0
                        ? 'Open the evidence'
                        : isDeriv
                          ? 'Back to Home'
                          : 'Save session'}
                  </Button>
                  {isDeriv ? (
                    <Button variant="ghost" size="sm" onClick={() => navigate('/connect')}>
                      Sync again
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {confirmReplace ? (
                <Tiny className="mt-2">
                  Opening this simulation loads it in place of your Deriv Demo trades. Your token stays
                  saved; sync again from Connect to restore them.
                </Tiny>
              ) : null}
            </Card>
          ) : null}

          {done && whatIf ? (
            <Card>
              <Eyebrow>Counterfactual</Eyebrow>
              <H3 className="mt-1">What if you&apos;d paused at the first flag?</H3>
              <div className="mt-3 rounded-xl border border-line bg-panel2/60 p-3">
                <PausePath w={whatIf} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-olive/35 bg-olive/[0.06] p-3.5">
                  <Small>Stop at trade {whatIf.pauseAt}</Small>
                  <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-olive">
                    {cash(whatIf.netAtPause)}
                  </div>
                  <Tiny>session result</Tiny>
                </div>
                <div className="rounded-xl border border-danger/35 bg-danger/[0.06] p-3.5">
                  <Small>What actually happened</Small>
                  <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-danger">
                    {cash(whatIf.finalNet)}
                  </div>
                  <Tiny>lowest {cash(whatIf.lowestAfter)}</Tiny>
                </div>
              </div>
              <Body className="mt-3">
                {whatIf.changeAfter < 0
                  ? `The ${whatIf.tradesAfter} trades after the first flag cost the session another ${cash(-whatIf.changeAfter)}.`
                  : `The ${whatIf.tradesAfter} trades after the first flag recovered ${cash(whatIf.changeAfter)}. A pause is not always cheaper; it is a chance to check in with your plan.`}
              </Body>
              <Tiny className="mt-1">
                Arithmetic on the trades that actually happened, not a prediction.
              </Tiny>
            </Card>
          ) : null}
        </div>

        {/* Right column: Commitments Board + Incoming Trades + Fingerprint */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <RowBetween className="mb-3">
              <H3 className="text-base">Your commitments</H3>
              <Badge
                label={`${crossedAt.size} of ${watched.length} crossed`}
                tone={crossedAt.size > 0 ? 'elevated' : 'ok'}
                dot
              />
            </RowBetween>
            <div className="space-y-1.5">
              {watched.map((id) => {
                const hit = crossedAt.get(id);
                return (
                  <div
                    key={id}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition duration-200',
                      hit
                        ? 'border-danger/35 bg-danger/[0.06]'
                        : 'border-line bg-panel2/60'
                    )}
                  >
                    {hit ? (
                      <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-ink">{ruleLabel(id)}</div>
                      {hit ? (
                        <div className="truncate text-[11px] tabular-nums text-muted">
                          {evidenceLine(hit.e)}
                        </div>
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-[3px] px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.06em] tabular-nums',
                        hit
                          ? 'bg-danger/15 text-danger'
                          : 'bg-ok/12 text-ok'
                      )}
                    >
                      {hit ? `Trade ${hit.step}` : 'Holding'}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <RowBetween className="mb-3">
              <H3 className="text-base">Incoming trades</H3>
              <Tiny className="tabular-nums">
                {recent.length ? `Latest ${recent.length}` : 'Waiting to start'}
              </Tiny>
            </RowBetween>
            {recent.length ? (
              <div className="space-y-1.5">
                {recent.map((fr) => {
                  const n = frames.indexOf(fr) + 1;
                  const t = fr.trade;
                  const win = t.outcome === 'win';
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl border px-3 py-2',
                        fr.crossed.length
                          ? 'border-danger/30 bg-danger/[0.04]'
                          : 'border-line bg-panel2/50'
                      )}
                    >
                      <Mono className="w-7 shrink-0 tabular-nums text-muted">#{n}</Mono>
                      <span
                        className={cn(
                          'rounded-[3px] px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.06em]',
                          win
                            ? 'bg-ok/15 text-ok'
                            : t.outcome === 'loss'
                              ? 'bg-danger/15 text-danger'
                              : 'bg-panel3 text-muted'
                        )}
                      >
                        {win ? 'WIN' : t.outcome === 'loss' ? 'LOSS' : 'EVEN'}
                      </span>
                      <span className="min-w-0 flex-1 text-[12.5px] tabular-nums text-ink2">
                        {isMt5 ? 'vol' : 'stake'} {stakeText(t.stake)}
                      </span>
                      <span
                        className={cn(
                          'text-[12.5px] font-bold tabular-nums',
                          t.profit < 0 ? 'text-danger' : 'text-ok'
                        )}
                      >
                        {t.profit >= 0 ? '+' : ''}
                        {cash(t.profit)}
                      </span>
                      {fr.crossed.length ? (
                        <Flag className="h-3.5 w-3.5 shrink-0 text-danger" />
                      ) : (
                        <span className="w-3.5 shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-line2 py-6 text-center text-[12.5px] text-muted">
                Press <span className="font-semibold text-ink">Start session</span> to stream trades.
              </div>
            )}
          </Card>

          <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-panel p-3.5 shadow-[var(--shadow-card)]">
            <Fingerprint className="mt-0.5 h-4 w-4 shrink-0 text-olive" />
            <div className="min-w-0">
              <Mono className="block break-all text-[11px] tabular-nums">
                {ENGINE_VERSION} · {isDeriv ? `${total} ${accountLabel} trades` : `seed ${SEED}`} ·{' '}
                fingerprint {frame ? fingerprint(frame.result) : '—'}
              </Mono>
              <Tiny className="mt-0.5">
                {isDeriv
                  ? 'Same trades and Constitution yield identical evidence every run.'
                  : 'Same seed and Constitution yield identical evidence every run.'}
              </Tiny>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
