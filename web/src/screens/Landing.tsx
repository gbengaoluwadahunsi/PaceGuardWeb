import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  Lock,
  Play,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import { Brand, ThemeToggle } from '../components/AppShell';
import { Badge, Button, Eyebrow, Small, Tiny } from '../components/ui';
import { useStore } from '../core/store/useStore';

const STEPS = [
  {
    num: '01',
    tag: 'Commit',
    icon: ShieldCheck,
    title: 'Define a Trading Constitution',
    body: 'Set max stake, daily loss floor, trade pace and loss-streak pause — as a personal commitment or a broker-managed policy.',
  },
  {
    num: '02',
    tag: 'Connect',
    icon: Activity,
    title: 'Bring in closed trades',
    body: 'Sync read-only from a Deriv Demo account, MT5 demo history, or any supported trading platform.',
  },
  {
    num: '03',
    tag: 'Inspect',
    icon: Eye,
    title: 'Read plain, auditable evidence',
    body: 'See the exact trade that crossed a limit, the metric against the threshold, and what pausing at the first flag would have changed — every signal traceable to a named rule.',
  },
];

const GUARDRAILS = [
  'Maximum stake',
  'Daily loss limit',
  'Trade frequency',
  'Loss-streak pause',
  'Post-loss stake escalation',
  'Rapid re-entry',
  'Session duration',
];

const BOUNDARIES = [
  'Never places, blocks or delays a trade.',
  'Never diagnoses emotion or predicts a market.',
  'Cooldowns are always voluntary.',
];

export default function Landing() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const completeOnboarding = useStore((x) => x.completeOnboarding);
  const consented = Boolean(s.profile.consentAt);
  const deriv = s.deriv;

  const enterApp = (target: '/home' | '/demo' | '/connect' | '/constitution') => {
    if (!consented) {
      completeOnboarding({});
    }
    navigate(target);
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="relative min-h-screen bg-deep text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-panel focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink focus:shadow-[var(--shadow-card)]"
      >
        Skip to content
      </a>
      <div className="pointer-events-none fixed inset-0 -z-10 ledger-grid ledger-grid-fade opacity-70" />
      <div className="pointer-events-none fixed inset-0 -z-10 app-glow-a" />
      <div className="pointer-events-none fixed inset-0 -z-10 app-glow-b" />

      {/* Top navbar */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Brand />

          <nav className="hidden items-center gap-7 md:flex">
            {[
              ['How it works', () => scrollToSection('how-it-works')],
              ['Guardrails', () => enterApp('/constitution')],
              ['Why PaceGuard', () => navigate('/why')],
              ['Live replay', () => enterApp('/demo')],
            ].map(([label, action]) => (
              <button
                key={label as string}
                type="button"
                onClick={action as () => void}
                className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted transition hover:text-ink"
              >
                {label as string}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Button size="sm" onClick={() => enterApp('/home')}>
              Open app
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        {/* Hero — typographic stage, not a stock photo */}
        <section className="relative overflow-hidden border-b border-line">
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[6px] tick-rule xl:block" />

          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 pt-12 pb-14 sm:px-8 sm:pt-16 sm:pb-20 lg:grid-cols-12 lg:gap-8 lg:pt-20">
            <div className="lg:col-span-7">
              <div className="rise-in inline-flex items-center gap-2 border border-line2 bg-panel/70 px-2.5 py-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-olive" />
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                  {deriv
                    ? `Account connected · ${deriv.accountId}`
                    : 'Behavioural guardrails for traders and brokers'}
                </span>
              </div>

              <h1 className="rise-in rise-in-1 mt-5 font-display text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.02em] text-ink text-balance sm:text-[3.6rem] lg:text-[4rem]">
                Know exactly when trading limits{' '}
                <em className="whitespace-nowrap text-olive">are crossed.</em>
              </h1>

              <p className="rise-in rise-in-2 mt-5 max-w-xl text-[15.5px] leading-relaxed text-ink2 sm:text-[16.5px]">
                Define trading commitments, import closed trades read-only, and see
                each one checked against the rules — with deterministic, auditable evidence
                and without ever placing, blocking or recommending a trade.
              </p>

              <div className="rise-in rise-in-2 mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={() => enterApp('/home')}>
                  Open the dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  icon={Play}
                  onClick={() => enterApp('/demo')}
                >
                  Watch the replay
                </Button>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9.5px] uppercase tracking-[0.13em] text-faint">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-olive" />
                  Read-only sync
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-olive" />
                  Deterministic engine
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-olive" />
                  Zero execution
                </span>
              </div>
            </div>

            {/* Instrument card */}
            <div className="relative lg:col-span-5">
              <div
                aria-hidden="true"
                className="absolute -right-3 -top-3 hidden h-full w-full rounded-xl border border-line2 bg-panel2/50 sm:block"
              />
              <div className="relative overflow-hidden rounded-xl border border-line2 bg-panel shadow-[var(--shadow-hero)]">
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-faint">
                    Session / Deriv Demo
                  </span>
                  <Badge label="3 crossed" tone="elevated" dot />
                </div>

                <div className="flex items-end justify-between gap-4 border-b border-line px-4 py-4">
                  <div>
                    <Eyebrow>Trade</Eyebrow>
                    <div className="mt-1 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.01em] tabular-nums text-ink">
                      12<span className="text-lg text-muted"> / 21</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <Eyebrow>Net result</Eyebrow>
                    <div className="mt-1 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.01em] tabular-nums text-danger">
                      −$10.22
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5 px-4 py-4">
                  {[
                    { label: 'Max stake', value: '$2.60', limit: 'Limit $2.00', pct: 96 },
                    { label: 'Daily loss', value: '−$10.22', limit: 'Limit −$8.00', pct: 94 },
                    { label: 'Rapid re-entry', value: '12s', limit: 'Limit 60s', pct: 82 },
                  ].map((row) => (
                    <div key={row.label}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[12px] font-medium text-muted">{row.label}</span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-danger">
                          {row.limit}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-3">
                        <span className="font-display text-lg font-semibold tabular-nums text-danger">
                          {row.value}
                        </span>
                        <div className="h-[4px] flex-1 overflow-hidden rounded-[1px] bg-panel3">
                          <div
                            className="h-full bg-danger"
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-line bg-panel2/70 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="h-3.5 w-3.5 shrink-0 text-olive" />
                    <span className="text-[11.5px] leading-4 text-ink2">
                      First warning: <strong className="text-ink">trade 9 (−$4.32)</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => enterApp('/demo')}
                    className="shrink-0 font-mono text-[9.5px] uppercase tracking-[0.12em] text-olive hover:underline"
                  >
                    Replay
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Ledger strip */}
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid grid-cols-1 border-t border-line sm:grid-cols-3">
              {[
                ['07', 'Core risk guardrails', 'plus 4 trend checks'],
                ['00', 'Trades executed', 'observation only'],
                ['100%', 'Deterministic', 'same inputs, same evidence'],
              ].map(([value, label, sub], i) => (
                <div
                  key={label}
                  className={`flex items-baseline gap-3 py-5 ${
                    i > 0 ? 'sm:border-l sm:border-line sm:pl-6' : ''
                  }`}
                >
                  <span className="font-display text-3xl font-semibold tabular-nums text-ink">
                    {value}
                  </span>
                  <div>
                    <div className="text-[12.5px] font-semibold text-ink">{label}</div>
                    <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                      {sub}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
          {/* How it works — a ledger, not three floating cards */}
          <section id="how-it-works" className="mt-16 scroll-mt-24">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <Eyebrow>How it works</Eyebrow>
                <h2 className="mt-2 font-display text-[1.7rem] font-semibold tracking-[-0.01em] text-ink text-balance">
                  Three steps from commitment to evidence.
                </h2>
              </div>
              <Small className="max-w-sm">
                No advice. No signals. Just defined limits, measured against what actually
                happened — with an audit trail a regulator can follow.
              </Small>
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-panel">
              {STEPS.map((st, i) => {
                const Icon = st.icon;
                return (
                  <div
                    key={st.num}
                    className={`group flex flex-col gap-3 p-5 transition hover:bg-panel2/50 sm:flex-row sm:items-start sm:gap-5 ${
                      i > 0 ? 'border-t border-line' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 sm:w-28 sm:shrink-0">
                      <span className="font-mono text-[11px] tabular-nums text-faint">
                        {st.num}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-md border border-line2 bg-panel2 text-olive">
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="sm:w-60 sm:shrink-0">
                      <div className="font-display text-lg font-semibold text-ink">{st.title}</div>
                      <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.16em] text-faint">
                        {st.tag}
                      </div>
                    </div>
                    <Small className="max-w-xl sm:pt-1">{st.body}</Small>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Guardrails + boundaries */}
          <section
            id="guardrails"
            className="mt-14 grid scroll-mt-24 grid-cols-1 gap-5 lg:grid-cols-12"
          >
            <div className="rounded-xl border border-line bg-panel p-5 lg:col-span-7 sm:p-6">
              <Eyebrow>Deterministic engine</Eyebrow>
              <h2 className="mt-2 font-display text-[1.5rem] font-semibold text-ink text-balance">
                7 core risk guardrails + 4 trend &amp; consistency checks
              </h2>
              <Small className="mt-1.5">
                Every insight carries the observed metric, your configured limit, the comparison
                window and confidence. Same inputs always produce the same result.
              </Small>

              <div className="mt-5 grid grid-cols-1 border-t border-line sm:grid-cols-2 sm:gap-x-6">
                {GUARDRAILS.map((g, i) => (
                  <div
                    key={g}
                    className={`flex items-center justify-between gap-3 border-b border-line py-2.5 ${
                      i === GUARDRAILS.length - 1 ? 'sm:border-b-0' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[12.5px] font-medium text-ink2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-olive" />
                      {g}
                    </span>
                    <span className="font-mono text-[9px] tabular-nums text-faint">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-5">
                <Button variant="secondary" size="sm" onClick={() => enterApp('/constitution')}>
                  Explore all guardrails
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="relative flex flex-col justify-between overflow-hidden rounded-xl bg-ink p-5 text-bg lg:col-span-5 sm:p-6">
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-signal" />
              <div>
                <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-bg/50">
                  Product boundaries
                </div>
                <h2 className="mt-2 font-display text-[1.7rem] font-semibold leading-tight text-balance">
                  Your agency, always.
                </h2>
                <div className="mt-4 space-y-3">
                  {BOUNDARIES.map((b) => (
                    <div key={b} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-bg" />
                      <span className="text-[12.5px] leading-5 text-bg/75">{b}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Button
                  variant="invert"
                  onClick={() => enterApp('/home')}
                >
                  Open dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
                {!consented ? (
                  <button
                    type="button"
                    onClick={() => navigate('/onboarding')}
                    className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-bg/60 transition hover:text-bg"
                  >
                    Review setup
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          {/* Closing statement */}
          <section className="mt-14 grid grid-cols-1 items-center gap-6 border-t border-line pt-10 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <Eyebrow>Built on evidence</Eyebrow>
              <p className="mt-2 max-w-2xl font-display text-[1.35rem] font-semibold leading-snug text-ink">
                PaceGuard does not tell anyone how to trade. It shows what actually happened
                against what was committed to — with deterministic, versioned evidence a trader
                can reflect on and a broker can report to a regulator.
              </p>
            </div>
            <div className="flex sm:col-span-4 sm:justify-end">
              <Button size="lg" onClick={() => enterApp('/demo')} icon={Play}>
                Watch the replay
              </Button>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-line bg-bg/60 py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 sm:px-8">
          <Tiny className="font-mono uppercase tracking-[0.1em]">
            PaceGuard · Behavioural trading guardrails
          </Tiny>
          <Tiny>Gbenga Oluwadahunsi · Not financial or medical advice</Tiny>
        </div>
      </footer>
    </div>
  );
}
