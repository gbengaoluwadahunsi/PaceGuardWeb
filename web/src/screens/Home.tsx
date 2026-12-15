import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { EventCard } from '../components/EventCard';
import {
  Badge,
  Body,
  Button,
  Card,
  Chip,
  EmptyState,
  Eyebrow,
  H1,
  H3,
  Row,
  SectionHead,
  Small,
  Stat,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
import { accountProviderLabel } from '../core/lib/accountLabel';
import {
  getActiveConstitution,
  getActiveCooldown,
  useStore,
} from '../core/store/useStore';
import { fmtDur, insightLabel, insightTone, money, ruleLabel } from '../core/lib/format';

export default function Home() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const resetDemo = useStore((x) => x.resetDemo);

  const active = getActiveConstitution(s);
  const a = s.analysis;
  const cd = getActiveCooldown(s);
  const summary = a?.summary ?? null;
  const state = summary?.behaviouralState ?? 'stable';
  const top = summary?.topEvaluation ?? null;
  const message =
    top?.message ??
    'Your current activity is within the commitments in your Constitution.';
  const ev0 = top?.evidence?.[0] ?? null;
  const adherence =
    summary?.adherenceRate != null ? Math.round(summary.adherenceRate * 100) + '%' : '—';
  const targetEvent = s.events.find((e) => !e.acknowledgedAt) ?? s.events[0] ?? null;

  const headline =
    state === 'stable'
      ? 'You are tracking within your commitments.'
      : state === 'watch'
        ? 'A pattern worth a look.'
        : 'A deviation from your baseline.';
  const badgeTone = state === 'elevated' ? 'elevated' : state === 'watch' ? 'warn' : 'ok';
  const badgeLabel = state === 'elevated' ? 'Elevated' : state === 'watch' ? 'Watch' : 'Stable';

  const f = a?.features ?? null;
  const seq = f
    ? f.lossStreak > 0
      ? `${f.lossStreak} loss${f.lossStreak > 1 ? 'es' : ''}`
      : 'Mixed'
    : '—';

  const insightEvent = top
    ? (s.events.find((x) => x.ruleId === top.ruleId && !x.acknowledgedAt) ??
      s.events.find((x) => x.ruleId === top.ruleId) ??
      null)
    : null;

  const greeting = s.profile.name.trim() ? `Hello, ${s.profile.name.trim()}` : 'Hello';

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Eyebrow>Friday, 18 December · Demo</Eyebrow>
          <H1 className="mt-1.5 text-[1.75rem] sm:text-[2.05rem]">{greeting}</H1>
          <Small className="mt-1">
            Your commitments, checked against observable trading activity.
          </Small>
        </div>
        <div className="flex items-center gap-2">
          {s.simulator.scenario ? <Badge label="Simulated data" tone="sim" dot /> : null}
          {s.deriv ? <Badge label={`${accountProviderLabel(s.deriv)} · ${s.deriv.accountId}`} tone="live" dot /> : null}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate('/connect')}
          >
            Data source
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {cd ? (
        <button
          onClick={() => navigate('/cooldown')}
          className="relative mb-5 flex w-full items-center gap-3.5 overflow-hidden rounded-xl border border-olive/35 bg-olive/[0.07] p-4 pl-[18px] text-left shadow-[var(--shadow-card)] transition hover:border-olive/55"
        >
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[2px] bg-olive" />
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-olive text-onolive">
            <Pause className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <H3 className="text-base">Voluntary pause in progress</H3>
            <Small>
              {cd.reason} ·{' '}
              {Math.max(1, Math.ceil((new Date(cd.endsAt).getTime() - Date.now()) / 60000))} min
              remaining
            </Small>
          </div>
          <ChevronRight className="h-4 w-4 text-muted" />
        </button>
      ) : null}

      {/* Top 2-column hero workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {!active ? (
            <Card hero className="flex h-full flex-col justify-between">
              <div>
                <Eyebrow>Step 1 · The commitment layer</Eyebrow>
                <H1 className="mt-2 text-[1.65rem]">
                  Start with your Trading Constitution.
                </H1>
                <Body className="mt-2 max-w-2xl">
                  Before a session, write down the limits and intentions you want to hold
                  yourself to. PaceGuard compares observable activity with these commitments
                  — not with generic advice.
                </Body>
              </div>
              <Row className="mt-5">
                <Button icon={ShieldCheck} onClick={() => navigate('/constitution/build')}>
                  Create my Constitution
                </Button>
                <Button variant="ghost" icon={Play} onClick={() => navigate('/demo')}>
                  Watch a live session
                </Button>
              </Row>
            </Card>
          ) : (
            <Card hero className="flex h-full flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <Eyebrow className="flex-1">Current behavioural summary</Eyebrow>
                  <Badge label={badgeLabel} tone={badgeTone} dot />
                </div>
                <H1 className="mt-2 text-[1.55rem] leading-snug">{headline}</H1>
                <Body className="mt-1.5">{message}</Body>
                {ev0 ? (
                  <div className="mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-panel2/80 px-3 py-1.5 text-[12.5px] text-muted">
                    <span>Evidence: {ev0.metric}</span>
                    <span className="font-bold tabular-nums text-olivesoft">
                      {String(ev0.observedValue)}
                      {ev0.unit ? ' ' + ev0.unit : ''}
                    </span>
                    {ev0.comparisonValue != null ? (
                      <span className="tabular-nums">
                        vs {String(ev0.comparisonValue)}
                        {ev0.unit ? ' ' + ev0.unit : ''}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 space-y-3">
                <Row>
                  <Chip icon={ShieldCheck} label={`v${active.version} active`} />
                  <Chip label={`${adherence} commitments met`} />
                </Row>
                <Row>
                  <Button variant="secondary" size="sm" onClick={() => navigate('/constitution')}>
                    Review Constitution
                  </Button>
                  {targetEvent?.id ? (
                    <Button size="sm" onClick={() => navigate(`/event/${targetEvent.id}`)}>
                      Review insight
                    </Button>
                  ) : null}
                </Row>
              </div>
            </Card>
          )}
        </div>

        <div className="lg:col-span-5">
          <Card className="relative flex h-full flex-col justify-between overflow-hidden border-line2">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-olive" />
            <div>
              <div className="flex items-center justify-between gap-3">
                <Eyebrow>Live session replay</Eyebrow>
                <Badge label="Interactive demo" tone="sim" />
              </div>
              <H3 className="mt-2 text-[1.35rem]">Watch commitments flip trade by trade.</H3>
              <Small className="mt-1.5">
                Stream the seeded Deriv-style session through the deterministic engine and watch
                each risk limit fill toward its boundary.
              </Small>
            </div>
            <Row className="mt-5">
              <Button icon={Play} onClick={() => navigate('/demo')}>
                Watch a live session
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                onClick={() => {
                  resetDemo();
                  toast('Session reset.');
                }}
              >
                Reset
              </Button>
            </Row>
          </Card>
        </div>
      </div>

      {s.trades.length && f ? (
        <section className="mt-6">
          <SectionHead
            title="This session"
            action={<Small className="tabular-nums">{f.eligibleCount} eligible trades</Small>}
          />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Trades" value={String(f.eligibleCount)} sub={`${f.tradesLastHour} in the last hour`} />
            <Stat label="Duration" value={fmtDur(f.sessionDurationMinutes * 60)} sub="first to latest trade" />
            <Stat
              label="Net result"
              value={money(f.netProfit)}
              sub="eligible trades"
              tone={f.netProfit < 0 ? 'attention' : 'ok'}
            />
            <Stat
              label="Current sequence"
              value={seq}
              sub="trailing outcomes"
              tone={f.lossStreak > 0 ? 'attention' : 'default'}
            />
          </div>
        </section>
      ) : (
        <section className="mt-6">
          <EmptyState
            icon={AlertCircle}
            title="No trading activity yet"
            text="Replay a labelled Deriv-style demo session and watch each trade checked against your Constitution as it arrives."
            action={
              <Button size="sm" icon={Play} onClick={() => navigate('/demo')}>
                Watch a live session
              </Button>
            }
          />
        </section>
      )}

      {(a?.summary && a.summary.triggeredCount && top) || s.events.length ? (
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {a?.summary && a.summary.triggeredCount && top ? (
            <section className={s.events.length ? 'lg:col-span-5' : 'lg:col-span-12'}>
              <SectionHead title="Primary insight" />
              <Card
                className={
                  top.kind === 'positive'
                    ? 'border-l-[3px] border-l-ok'
                    : top.kind === 'trend'
                      ? 'border-l-[3px] border-l-info'
                      : 'border-l-[3px] border-l-danger'
                }
              >
                <div className="flex items-center justify-between gap-3">
                  <Eyebrow>Spotlight</Eyebrow>
                  <Badge label={insightLabel(top)} tone={insightTone(top)} dot />
                </div>
                <H3 className="mt-2">{top.title || ruleLabel(top.ruleId)}</H3>
                <Body className="mt-1">{top.message}</Body>
                <Row className="mt-4">
                  {insightEvent?.id ? (
                    <Button size="sm" onClick={() => navigate(`/event/${insightEvent.id}`)}>
                      See the evidence
                    </Button>
                  ) : null}
                  <Button variant="ghost" size="sm" onClick={() => navigate('/insights')}>
                    All insights
                  </Button>
                </Row>
              </Card>
            </section>
          ) : null}

          {s.events.length ? (
            <section
              className={
                a?.summary && a.summary.triggeredCount && top
                  ? 'lg:col-span-7'
                  : 'lg:col-span-12'
              }
            >
              <SectionHead
                title="Recent behavioural events"
                action={
                  <button
                    onClick={() => navigate('/activity')}
                    className="text-[12.5px] font-semibold text-olive transition hover:text-ink"
                  >
                    View activity
                  </button>
                }
              />
              <div className="space-y-2.5">
                {s.events.slice(0, 3).map((e) => (
                  <EventCard key={e.id || e.dedupeKey} event={e} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      <Tiny className="mt-8 text-center">
        Behavioural observation for traders and brokers, not financial or medical advice.
      </Tiny>
    </div>
  );
}
