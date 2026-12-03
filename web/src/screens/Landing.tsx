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
import { Badge, Button, Card, Eyebrow, Small, Tiny } from '../components/ui';
import { useStore } from '../core/store/useStore';

const STEPS = [
  {
    num: '01',
    icon: ShieldCheck,
    title: 'Write your Constitution',
    body: 'Commit to your max stake, daily loss floor, trade pace, and loss-streak pause before emotions enter the session.',
  },
  {
    num: '02',
    icon: Activity,
    title: 'Connect your account',
    body: 'Sync closed trades read-only from your Deriv Demo account or MT5 history — or replay a seeded session offline.',
  },
  {
    num: '03',
    icon: Eye,
    title: 'Inspect plain evidence',
    body: 'See the exact trade that broke your plan, the metric vs. your limit, and what pausing at the first flag would have changed.',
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
      <div className="pointer-events-none fixed inset-0 -z-10 app-glow-a" />
      <div className="pointer-events-none fixed inset-0 -z-10 app-glow-b" />

      {/* Top navbar */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Brand />

          <nav className="hidden items-center gap-6 text-[13px] font-semibold text-muted md:flex">
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="transition hover:text-ink"
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => enterApp('/constitution')}
              className="transition hover:text-ink"
            >
              Guardrails
            </button>
            <button
              type="button"
              onClick={() => navigate('/why')}
              className="transition hover:text-ink"
            >
              Why PaceGuard
            </button>
            <button
              type="button"
              onClick={() => enterApp('/demo')}
              className="transition hover:text-ink"
            >
              Live replay
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Button size="sm" onClick={() => enterApp('/home')}>
              Get started
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Full-bleed dark-emerald Hero with aerial floor background */}
        <section className="relative overflow-hidden border-b border-line bg-[#06130c]">
          <img
            src="/hero-trading-floor.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-80"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(100deg, rgba(6, 19, 12, 0.90) 0%, rgba(6, 19, 12, 0.72) 52%, rgba(6, 19, 12, 0.44) 100%)',
            }}
          />

          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-5 pt-12 pb-16 sm:px-8 sm:pt-16 sm:pb-20 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-[#4ade80]" />
                <span className="text-[11.5px] font-semibold text-[#e6f0e9]">
                  {deriv
                    ? `Account connected · ${deriv.accountId}`
                    : 'Read-only trading risk mirror'}
                </span>
              </div>

              <h1 className="mt-5 font-display text-[2.35rem] font-extrabold leading-[1.06] tracking-[-0.035em] text-white sm:text-[3.1rem]">
                Know when you cross your own trading limits.
              </h1>

              <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-[#d3e0d7] sm:text-[16.5px]">
                Write a pre-session <span className="font-semibold text-white">Trading Constitution</span>,
                import closed trades from your Deriv Demo account or MT5 history, and see each
                one checked against your rules — without ever placing, blocking, or recommending a
                trade.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={() => enterApp('/home')}>
                  Get started
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  icon={Play}
                  onClick={() => enterApp('/demo')}
                  className="border-white/25 bg-white/10 text-white backdrop-blur-md hover:border-white/40 hover:bg-white/20"
                >
                  Watch live replay
                </Button>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-semibold text-[#cde0d3]">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#4ade80]" />
                  Read-only account sync
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#4ade80]" />
                  Deterministic rules engine
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#4ade80]" />
                  Zero trade execution
                </span>
              </div>
            </div>

            {/* Interactive product preview card */}
            <div className="lg:col-span-6">
              <Card hero className="relative overflow-hidden bg-panel/95 p-5 shadow-2xl backdrop-blur-md sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                <div>
                  <Eyebrow>Live session snapshot</Eyebrow>
                  <div className="mt-1 flex items-baseline gap-2 font-display text-2xl font-extrabold tabular-nums text-ink">
                    <span>Trade 12</span>
                    <span className="text-sm font-semibold text-muted">/ 21</span>
                  </div>
                </div>
                <div className="text-right">
                  <Badge label="3 limits crossed" tone="elevated" dot />
                  <div className="mt-1.5 font-display text-xl font-extrabold tabular-nums text-danger">
                    −$10.22
                  </div>
                </div>
              </div>

              {/* Mini threshold bars */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-danger/30 bg-danger/[0.05] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted">Max stake</span>
                    <span className="font-bold text-danger">Limit $2.00</span>
                  </div>
                  <div className="mt-1 font-display text-lg font-extrabold tabular-nums text-danger">
                    $2.60
                  </div>
                  <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-panel3">
                    <div className="h-full w-[96%] rounded-full bg-danger" />
                  </div>
                </div>

                <div className="rounded-xl border border-danger/30 bg-danger/[0.05] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted">Daily loss</span>
                    <span className="font-bold text-danger">Limit −$8.00</span>
                  </div>
                  <div className="mt-1 font-display text-lg font-extrabold tabular-nums text-danger">
                    −$10.22
                  </div>
                  <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-panel3">
                    <div className="h-full w-[94%] rounded-full bg-danger" />
                  </div>
                </div>
              </div>

              {/* Mini commitment rows */}
              <div className="mt-3.5 space-y-1.5">
                <div className="flex items-center justify-between rounded-xl border border-danger/30 bg-danger/[0.05] px-3 py-2">
                  <span className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                    <AlertCircle className="h-4 w-4 text-danger" />
                    Loss-streak pause (3 losses)
                  </span>
                  <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[11px] font-bold tabular-nums text-danger">
                    Trade 9
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-danger/30 bg-danger/[0.05] px-3 py-2">
                  <span className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                    <AlertCircle className="h-4 w-4 text-danger" />
                    Rapid re-entry (12s vs 60s)
                  </span>
                  <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[11px] font-bold tabular-nums text-danger">
                    Trade 12
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-line bg-panel2/70 px-3 py-2">
                  <span className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                    <CheckCircle2 className="h-4 w-4 text-ok" />
                    Session duration (24m vs 45m)
                  </span>
                  <span className="rounded-full bg-ok/12 px-2 py-0.5 text-[11px] font-bold text-ok">
                    Holding
                  </span>
                </div>
              </div>

              {/* Counterfactual insight strip */}
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-olive/30 bg-olive/[0.07] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <TrendingDown className="h-4 w-4 shrink-0 text-olive" />
                  <span className="text-[12px] font-medium text-ink2">
                    First warning fired at <strong className="text-ink">Trade 9 (−$4.32)</strong> — 3
                    trades before the money limit broke.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => enterApp('/demo')}
                  className="shrink-0 text-[12px] font-bold text-olive hover:underline"
                >
                  Replay
                </button>
              </div>
            </Card>
          </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
          {/* How it works */}
          <section id="how-it-works" className="mt-14 scroll-mt-24">
          <div className="mb-5">
            <Eyebrow>How it works</Eyebrow>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-[-0.02em] text-ink">
              Three steps from commitment to evidence.
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {STEPS.map((st) => {
              const Icon = st.icon;
              return (
                <Card key={st.num} className="flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-olive/12 text-olive">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-xs font-bold text-faint">{st.num}</span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-ink">{st.title}</h3>
                    <Small className="mt-1.5">{st.body}</Small>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Guardrails & Boundaries */}
        <section id="guardrails" className="mt-14 scroll-mt-24 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="flex flex-col justify-between lg:col-span-7">
            <div>
              <Eyebrow>Deterministic engine</Eyebrow>
              <h2 className="mt-1.5 font-display text-xl font-bold text-ink">
                7 core risk guardrails + 4 trend &amp; consistency checks
              </h2>
              <Small className="mt-1">
                Every insight carries the observed metric, your configured limit, the comparison
                window, and confidence — same inputs always produce the same result.
              </Small>
              <div className="mt-4 flex flex-wrap gap-2">
                {GUARDRAILS.map((g) => (
                  <span
                    key={g}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel2 px-3 py-1.5 text-[12.5px] font-semibold text-ink2"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-olive" />
                    {g}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-5">
              <Button variant="secondary" size="sm" onClick={() => enterApp('/constitution')}>
                Explore all guardrails
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col justify-between lg:col-span-5">
            <div>
              <Eyebrow>Product boundaries</Eyebrow>
              <h2 className="mt-1.5 font-display text-xl font-bold text-ink">
                Your agency, always.
              </h2>
              <Small className="mt-1.5">
                PaceGuard never places, blocks, or recommends trades, and never diagnoses emotion
                or predicts market outcomes. Cooldowns are always voluntary.
              </Small>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Button onClick={() => enterApp('/home')}>
                Open dashboard
                <ArrowRight className="h-4 w-4" />
              </Button>
              {!consented ? (
                <Button variant="ghost" size="sm" onClick={() => navigate('/onboarding')}>
                  Review setup wizard
                </Button>
              ) : null}
            </div>
          </Card>
        </section>
        </div>
      </main>

      <footer className="border-t border-line bg-bg/60 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 sm:px-8">
          <Tiny>PaceGuard · Trading guardrails for self-directed traders</Tiny>
          <Tiny>Gbenga Oluwadahunsi · Not financial or medical advice</Tiny>
        </div>
      </footer>
    </div>
  );
}
