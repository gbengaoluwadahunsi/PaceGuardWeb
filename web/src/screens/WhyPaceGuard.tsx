import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import {
  Badge,
  Body,
  Button,
  Card,
  Eyebrow,
  H1,
  H3,
  PageHeader,
  Row,
  Small,
  Tiny,
} from '../components/ui';
import { useStore } from '../core/store/useStore';

const PROBLEMS = [
  {
    num: '01',
    icon: ShieldCheck,
    title: 'Pre-session limits live only in your head',
    body: 'Traders tell themselves "max $2 stake, stop at -$8 today", then quietly override it during a losing streak. PaceGuard turns those intentions into a versioned Trading Constitution with 7 measurable commitments plus 4 automatic pattern checks.',
  },
  {
    num: '02',
    icon: TrendingDown,
    title: 'Trade history only shows P/L after the damage is done',
    body: 'A flat MT5 or Deriv log does not warn you when pace spikes (11 trades/hr), stakes jump 1.5× after a loss, or you re-enter in 12 seconds. PaceGuard flags Trade 9 (−$4.32) — three trades before money limits break — saving −$4.59 in follow-on losses.',
  },
  {
    num: '03',
    icon: Lock,
    title: 'Self-awareness without lockouts or emotion guesswork',
    body: 'Brokers should not freeze accounts or make clinical claims about mood. PaceGuard works across Deriv Options and Deriv MT5 as a read-only mirror: plain evidence, confidence levels, and optional voluntary pauses.',
  },
];

const PLATFORM_ITEMS = [
  'Candlestick charts & 21+ timeframes',
  'Built-in technical indicators & drawing tools',
  'Pending order types & multi-threaded backtesting',
  'Fast market execution & automated EAs',
];

const PACEGUARD_ITEMS = [
  'Versioned Trading Constitution before a session',
  'Trade-by-trade checks on 7 commitments + 4 automatic pattern checks',
  'Evidence-first flags (observed value vs. your limit)',
  'Counterfactual "what if you paused at first flag" math',
];

export default function WhyPaceGuard() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const completeOnboarding = useStore((x) => x.completeOnboarding);
  const consented = Boolean(s.profile.consentAt);

  const go = (path: '/home' | '/demo' | '/constitution' | '/connect') => {
    if (!consented) completeOnboarding({});
    navigate(path);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Product thesis"
        title="Why PaceGuard"
        subtitle="Execution platforms give you charts. PaceGuard protects your plan."
        right={<Badge label="Read-only guardrail" tone="ok" dot />}
      />

      {/* One-line pitch hero */}
      <Card hero>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Eyebrow>The core problem</Eyebrow>
          <Badge label="Deriv · MT5" tone="sim" />
        </div>
        <H1 className="mt-2 text-[1.6rem] leading-snug sm:text-[1.85rem]">
          What happens to the trader between clicks.
        </H1>
        <Body className="mt-2 max-w-3xl text-ink2">
          MT4, MT5, and Deriv solve <strong className="text-ink">market execution</strong> —
          indicators, order types, and speed. None of them catch the moment a self-directed trader
          abandons their own pre-session risk rules mid-session. PaceGuard sits beside your
          Deriv Demo account (and MT5 history) as a read-only mirror that catches the exact trade
          where your rules break.
        </Body>
        <div className="mt-4 rounded-xl border border-olive/30 bg-olive/[0.07] px-4 py-3 text-[13px] font-medium text-ink2">
          <span className="font-bold text-olive">In one line: </span>
          &ldquo;MT4 and MT5 give traders charts and execution — PaceGuard gives them a read-only
          guardrail that catches the exact trade where they break their own risk plan, with plain
          evidence and zero trade interference.&rdquo;
        </div>
        <Row className="mt-4">
          <Button icon={Play} onClick={() => go('/demo')}>
            Watch live replay
          </Button>
          <Button variant="secondary" onClick={() => go('/constitution')}>
            View Constitution
          </Button>
          <Button variant="ghost" onClick={() => go('/connect')}>
            Connect Deriv / MT5
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Row>
      </Card>

      {/* MT4/MT5/Deriv vs PaceGuard */}
      <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-panel3 text-muted">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <Eyebrow>Execution platforms</Eyebrow>
              <H3 className="text-base">What MT4, MT5 &amp; Deriv solve</H3>
            </div>
          </div>
          <ul className="mt-4 space-y-2.5">
            {PLATFORM_ITEMS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13px] text-muted">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-faint" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="border-olive/30 bg-olive/[0.03]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive/15 text-olive">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <Eyebrow className="text-olive">Personal guardrails</Eyebrow>
              <H3 className="text-base">What PaceGuard solves</H3>
            </div>
          </div>
          <ul className="mt-4 space-y-2.5">
            {PACEGUARD_ITEMS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13px] font-medium text-ink2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-olive" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      {/* 3 concrete problems */}
      <section className="mt-7">
        <Eyebrow className="mb-3">3 gaps in self-directed trading</Eyebrow>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PROBLEMS.map((p) => {
            const Icon = p.icon;
            return (
              <Card key={p.num} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive/12 text-olive">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="font-mono text-xs font-bold text-faint">{p.num}</span>
                  </div>
                  <H3 className="mt-3.5 text-[16px] leading-snug">{p.title}</H3>
                  <Small className="mt-2">{p.body}</Small>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Why deterministic engine */}
      <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-panel3 text-olive">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <Eyebrow>Architecture</Eyebrow>
              <H3 className="text-base">Why deterministic rules, not probabilistic AI</H3>
            </div>
          </div>
          <Body className="mt-3 text-[13.5px]">
            Checking whether a <span className="font-semibold tabular-nums text-ink">$2.60</span>{' '}
            stake exceeds a <span className="font-semibold tabular-nums text-ink">$2.00</span>{' '}
            limit, or whether <span className="font-semibold tabular-nums text-ink">−$8.01</span>{' '}
            crosses an <span className="font-semibold tabular-nums text-ink">$8.00</span> daily
            floor, requires exact math — not an LLM or classifier guessing probabilities. Same inputs
            and Constitution always yield the exact same evidence and fingerprint.
          </Body>
        </Card>

        <Card>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-panel3 text-olive">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <Eyebrow>Product boundaries</Eyebrow>
              <H3 className="text-base">What PaceGuard never does</H3>
            </div>
          </div>
          <Body className="mt-3 text-[13.5px]">
            PaceGuard never places, blocks, or recommends trades. It never infers emotion, diagnoses
            a condition, or predicts market outcomes. Every flagged event cites the observed metric,
            your own baseline, and confidence — leaving every trading decision in your hands.
          </Body>
        </Card>
      </section>

      <Tiny className="mt-7 text-center">
        PaceGuard · Read-only trading guardrails for Deriv &amp; MT5
      </Tiny>
    </div>
  );
}
