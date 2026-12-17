import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Binary,
  BrainCircuit,
  CheckCircle2,
  Dices,
  Fingerprint,
  FlaskConical,
  GitCompareArrows,
  Play,
  RefreshCw,
  Scale,
  ShieldCheck,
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
import { buildReplay, fingerprint } from '@sdk/replay';
import { DEFAULT_COMMITMENTS } from '@sdk/data/constitution';
import { ENGINE_VERSION, RULE_VERSION } from '@sdk/engine';
import { money, ruleLabel } from '@sdk/lib/format';
import { getActiveConstitution, useStore } from '../core/store/useStore';
import { cn } from '../lib/cn';
import type { Evaluation } from '@sdk/types';

interface BenchmarkRow {
  name: string;
  kind: 'rules' | 'ml' | 'baseline';
  recall: string;
  precision: string;
  falseAlerts: string;
  labels: string;
}

const BENCHMARK: BenchmarkRow[] = [
  {
    name: 'PaceGuard rules (as shipped)',
    kind: 'rules',
    recall: '86.1%',
    precision: '26.1%',
    falseAlerts: '7.93',
    labels: '0 labelled traders',
  },
  {
    name: 'PaceGuard rules, re-armed (variant)',
    kind: 'rules',
    recall: '93.1%',
    precision: '29.6%',
    falseAlerts: '9.57',
    labels: '0 labelled traders',
  },
  {
    name: 'Windowed MLP @ matched false-alert rate',
    kind: 'ml',
    recall: '89.2%',
    precision: '37.1%',
    falseAlerts: '3.37',
    labels: '180 labelled traders',
  },
  {
    name: 'Gaussian HMM @ matched false-alert rate',
    kind: 'ml',
    recall: '76.4%',
    precision: '21.4%',
    falseAlerts: '5.85',
    labels: '180 labelled traders',
  },
  {
    name: 'Random alerts at the rules’ rate',
    kind: 'baseline',
    recall: '52.4%',
    precision: '13.6%',
    falseAlerts: '9.20',
    labels: '—',
  },
];

const WHEN_TO_USE = [
  {
    icon: Binary,
    title: 'Deterministic rules',
    tone: 'rules' as const,
    points: [
      'A limit is a number a trader wrote down — exact comparison, never a guess.',
      'Same trades + same Constitution + same engine version = same verdict and fingerprint.',
      'Every alert cites the rule, version, threshold and observed value.',
      'Works on day one with zero training labels.',
    ],
  },
  {
    icon: BrainCircuit,
    title: 'Probabilistic models',
    tone: 'ml' as const,
    points: [
      'Good for triage and ranking where uncertainty is acceptable.',
      'Needs labelled historical episodes; real traders rarely have them.',
      'Scores drift with retraining, seed and data — hard to cite in a dispute.',
      'Cannot name the rule that was broken; evidence is a score, not a fact.',
    ],
  },
];

function evidenceText(e: Evaluation): string {
  const ev = e.evidence[0];
  if (!ev) return e.message ?? 'No evidence recorded';
  const unit = ev.unit ? ` ${ev.unit}` : '';
  const cmp = ev.comparisonValue != null ? ` vs limit ${ev.comparisonValue}${unit}` : '';
  return `${ev.metric}: observed ${ev.observedValue}${unit}${cmp}`;
}

function illustrativeScore(): number {
  return Math.round((0.58 + Math.random() * 0.34) * 100) / 100;
}

export default function Approach() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const commitments = getActiveConstitution(s)?.commitments ?? DEFAULT_COMMITMENTS;

  const replay = useMemo(() => buildReplay('escalation', commitments), [commitments]);
  const choice = useMemo(() => {
    const flaggedIndex = replay.frames.findIndex((f) => f.crossed.length > 0);
    const idx = flaggedIndex >= 0 ? flaggedIndex : 0;
    return { frame: replay.frames[idx], index: idx };
  }, [replay]);

  const detFingerprint = useMemo(
    () => (choice.frame ? fingerprint(choice.frame.result) : '--------'),
    [choice.frame]
  );

  const [runs, setRuns] = useState<Array<{ det: string; prob: number }>>(() => [
    { det: detFingerprint, prob: illustrativeScore() },
  ]);
  const [lastProb, setLastProb] = useState<number>(() => runs[0]?.prob ?? 0.5);

  const rerun = () => {
    const prob = illustrativeScore();
    setLastProb(prob);
    setRuns((prev) => [...prev, { det: detFingerprint, prob }].slice(-6));
  };

  const evals = choice.frame?.crossed.length
    ? choice.frame.crossed
    : (choice.frame?.result.evaluations.filter((e) => e.triggered) ?? []);
  const featured = evals[0];

  return (
    <div>
      <PageHeader
        eyebrow="Architecture · for the talk"
        title="Deterministic vs probabilistic"
        subtitle="Same trade, two philosophies: an exact rule check you can audit, or a score you have to trust."
        right={<Badge label="Simulated data" tone="sim" dot />}
      />

      <Card hero>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Eyebrow>The question</Eyebrow>
          <Badge label="No model in the risk path" tone="ok" dot />
        </div>
        <H1 className="mt-2 text-[1.55rem] leading-snug sm:text-[1.8rem]">
          In fintech, the right question is not “how accurate is the model?” — it is “can you
          show your work?”
        </H1>
        <Body className="mt-2 max-w-3xl">
          A probabilistic model answers <em>“how likely is this to be a breach?”</em> with a
          number that can change on a retrain. A deterministic engine answers{' '}
          <em>“did this observable value cross the limit the trader wrote down?”</em> with a
          fact that is the same every time. PaceGuard draws the line: rules decide, evidence
          explains, and no classifier is allowed to guess its way into a risk verdict.
        </Body>
        <Row className="mt-4">
          <Button variant="secondary" icon={Play} onClick={() => navigate('/demo')}>
            Watch the replay
          </Button>
          <Button icon={FlaskConical} onClick={() => navigate('/lab')}>
            Open the tamper lab
          </Button>
          <Button variant="ghost" icon={ShieldCheck} onClick={() => navigate('/why')}>
            Why PaceGuard
          </Button>
        </Row>
      </Card>

      {/* Interactive comparison */}
      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-panel3 text-olive">
              <GitCompareArrows className="h-4 w-4" />
            </div>
            <div>
              <Eyebrow>Live comparison</Eyebrow>
              <H3 className="text-base">One flagged trade from the seeded replay</H3>
            </div>
          </div>
          <Badge label="Simulated session" tone="sim" />
        </div>

        {choice.frame ? (
          <Card flat className="mb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Tiny>Trade #{choice.index + 1} in the escalation replay</Tiny>
                <div className="mt-1 font-display text-[1.25rem] font-semibold tabular-nums text-ink">
                  Stake {money(choice.frame.trade.stake, 'USD')}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge
                  label={`P/L ${money(choice.frame.trade.profit, 'USD')}`}
                  tone={choice.frame.trade.profit < 0 ? 'elevated' : 'neutral'}
                />
                <Badge label={`Engine ${ENGINE_VERSION}`} tone="neutral" />
                <Badge label={`Rules ${RULE_VERSION}`} tone="neutral" />
              </div>
            </div>
          </Card>
        ) : null}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="border-olive/35 bg-olive/[0.03]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive/15 text-olive">
                  <Binary className="h-4 w-4" />
                </div>
                <div>
                  <Eyebrow className="text-olive">Deterministic</Eyebrow>
                  <H3 className="text-base">Exact rule check</H3>
                </div>
              </div>
              <Badge label="PaceGuard" tone="ok" />
            </div>

            {featured ? (
              <>
                <div className="mt-4 rounded-lg border border-olive/25 bg-panel/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">
                      {ruleLabel(featured.ruleId)}
                    </span>
                    <Badge label="Triggered" tone="elevated" />
                  </div>
                  <div className="mt-2 font-mono text-[11.5px] leading-relaxed text-ink2">
                    {evidenceText(featured)}
                  </div>
                  <div className="mt-2 rounded-md border border-line bg-panel2/70 p-2.5 text-[12px] leading-5 text-muted">
                    {featured.evidence[0]?.explanation ?? featured.message}
                  </div>
                </div>
                {evals.length > 1 ? (
                  <ul className="mt-3 space-y-1.5">
                    {evals.slice(1, 3).map((e) => (
                      <li key={e.ruleId} className="flex items-start gap-2 text-[12.5px] text-muted">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-olive" />
                        <span>
                          {ruleLabel(e.ruleId)} — {evidenceText(e)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : (
              <Small className="mt-4">No rule crossed on this trade.</Small>
            )}

            <div className="mt-4 flex items-center gap-2 rounded-lg border border-line bg-panel2/70 px-3 py-2.5">
              <Fingerprint className="h-4 w-4 shrink-0 text-olive" />
              <span className="font-mono text-[11.5px] text-ink2">
                fingerprint {detFingerprint}
              </span>
              <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.08em] text-faint">
                same every run
              </span>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-panel3 text-muted">
                  <Dices className="h-4 w-4" />
                </div>
                <div>
                  <Eyebrow>Probabilistic</Eyebrow>
                  <H3 className="text-base">Learned risk score</H3>
                </div>
              </div>
              <Badge label="Illustrative only" tone="sim" />
            </div>

            <div className="mt-4 rounded-lg border border-line bg-panel2/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-ink">Breach probability</span>
                <Badge label="Score, not a rule" tone="neutral" />
              </div>
              <div className="mt-2 font-display text-[2rem] font-semibold leading-none tabular-nums text-ink">
                {lastProb.toFixed(2)}
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-[2px] bg-panel3">
                <div
                  className="h-full rounded-[2px] bg-muted transition-all duration-300"
                  style={{ width: `${Math.round(lastProb * 100)}%` }}
                />
              </div>
              <div className="mt-2 font-mono text-[11.5px] leading-relaxed text-muted">
                No named rule. Output depends on training labels, threshold and model weights.
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-dashed border-line2 bg-transparent px-3 py-2.5">
              <Tiny>
                Illustrative score for the demo — not a trained model and never used by
                PaceGuard. It is here only to show how a probability behaves between runs.
              </Tiny>
            </div>
          </Card>
        </div>

        <Card className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Eyebrow>Reproducibility test</Eyebrow>
              <Small className="mt-1">
                Re-run both engines on the same trade. The deterministic fingerprint must never
                change; the probabilistic score will.
              </Small>
            </div>
            <Button icon={RefreshCw} onClick={rerun}>
              Re-run both
            </Button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-olive/25 bg-olive/[0.03] p-3">
              <Eyebrow className="text-olive">Deterministic runs</Eyebrow>
              <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
                {runs.map((r, i) => (
                  <span
                    key={`det-${i}`}
                    className="rounded-[3px] border border-olive/25 bg-panel/70 px-2 py-1 text-ink2"
                  >
                    {r.det}
                  </span>
                ))}
              </div>
              <Tiny className="mt-2">
                {new Set(runs.map((r) => r.det)).size === 1
                  ? `All ${runs.length} run${runs.length === 1 ? '' : 's'} identical`
                  : 'Mismatch — determinism broken'}
              </Tiny>
            </div>
            <div className="rounded-lg border border-line bg-panel2/70 p-3">
              <Eyebrow>Probabilistic runs</Eyebrow>
              <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
                {runs.map((r, i) => (
                  <span
                    key={`prob-${i}`}
                    className={cn(
                      'rounded-[3px] border border-line2 bg-panel px-2 py-1 text-ink2',
                      i === runs.length - 1 && 'border-ink/30 font-semibold text-ink'
                    )}
                  >
                    {r.prob.toFixed(2)}
                  </span>
                ))}
              </div>
              <Tiny className="mt-2">
                {new Set(runs.map((r) => r.prob)).size > 1
                  ? 'Scores vary on the same input'
                  : 'Re-run to draw another score'}
              </Tiny>
            </div>
          </div>
        </Card>
      </section>

      {/* Benchmark */}
      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-panel3 text-olive">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <Eyebrow>Offline benchmark</Eyebrow>
              <H3 className="text-base">Rules vs learned models on the same labelled cohort</H3>
            </div>
          </div>
          <Badge label="Simulated · 300 traders" tone="sim" dot />
        </div>

        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line">
                  {['Detector', 'Episode recall', 'Alert precision', 'False alerts / 100 steady', 'Training data'].map(
                    (h) => (
                      <th
                        key={h}
                        className="pb-2 pr-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-faint last:pr-0"
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {BENCHMARK.map((row) => (
                  <tr key={row.name} className="border-b border-line/70 last:border-b-0">
                    <td className="py-3 pr-3 text-[12.5px] font-medium text-ink">
                      <span className="flex items-center gap-2">
                        {row.kind === 'rules' ? (
                          <Binary className="h-3.5 w-3.5 shrink-0 text-olive" />
                        ) : row.kind === 'ml' ? (
                          <BrainCircuit className="h-3.5 w-3.5 shrink-0 text-muted" />
                        ) : (
                          <Dices className="h-3.5 w-3.5 shrink-0 text-faint" />
                        )}
                        {row.name}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-[12.5px] tabular-nums text-ink2">{row.recall}</td>
                    <td className="py-3 pr-3 text-[12.5px] tabular-nums text-ink2">{row.precision}</td>
                    <td className="py-3 pr-3 text-[12.5px] tabular-nums text-ink2">{row.falseAlerts}</td>
                    <td className="py-3 text-[12.5px] text-muted">{row.labels}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 rounded-lg border border-line bg-panel2/60 p-3.5">
            <Body className="text-[13px]">
              <strong className="text-ink">Read this honestly:</strong> the learned MLP is
              competitive — about 3 points more recall and fewer false alerts — and it needed
              180 labelled traders to get there. Real traders have no such labels, and a
              regulator cannot be handed a score where a named rule belongs. PaceGuard ships
              the deterministic rules; the benchmark is evidence that rules are viable, not
              proof that models are useless.
            </Body>
            <Tiny className="mt-2">
              Test set: 60 held-out synthetic traders, 17,168 trades, 288 episodes. Source:
              backend/research/results/RESULTS.md. Never runs in the app.
            </Tiny>
          </div>
        </Card>
      </section>

      {/* When to use which */}
      <section className="mt-6">
        <Eyebrow className="mb-3">Where each approach belongs</Eyebrow>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {WHEN_TO_USE.map((block) => {
            const Icon = block.icon;
            return (
              <Card
                key={block.title}
                className={cn(
                  block.tone === 'rules' && 'border-olive/30 bg-olive/[0.03]'
                )}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-xl',
                      block.tone === 'rules'
                        ? 'bg-olive/15 text-olive'
                        : 'bg-panel3 text-muted'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <H3 className="text-base">{block.title}</H3>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {block.points.map((pt) => (
                    <li
                      key={pt}
                      className={cn(
                        'flex items-start gap-2.5 text-[13px]',
                        block.tone === 'rules' ? 'text-ink2' : 'text-muted'
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0',
                          block.tone === 'rules' ? 'text-olive' : 'text-faint'
                        )}
                      />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      </section>

      <Card className="mt-6 border-olive/30 bg-olive/[0.04]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="max-w-2xl">
            <Eyebrow className="text-olive">The takeaway for the talk</Eyebrow>
            <Body className="mt-2 text-[14px] text-ink2">
              Use probabilistic models where a wrong guess is cheap — ranking, triage, fraud
              signals to investigate. Use deterministic rules where a verdict must be
              explainable, repeatable and defensible. PaceGuard is built for the second case,
              and the research shows the rules hold their own without needing a single label.
            </Body>
          </div>
          <Button icon={ArrowRight} onClick={() => navigate('/why')}>
            Back to the thesis
          </Button>
        </div>
      </Card>

      <Tiny className="mt-7 text-center">
        PaceGuard · Deterministic evidence, never a probabilistic verdict
      </Tiny>
    </div>
  );
}
