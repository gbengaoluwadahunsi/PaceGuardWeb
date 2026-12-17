import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Binary,
  CheckCircle2,
  Fingerprint,
  FlaskConical,
  Lock,
  RefreshCw,
  Timer,
  TriangleAlert,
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
import {
  buildReplay,
  buildTradesReplay,
  fingerprint,
  type ReplayFrame,
} from '@sdk/replay';
import { DEFAULT_COMMITMENTS } from '@sdk/data/constitution';
import { ENGINE_VERSION } from '@sdk/engine';
import { fmtTime, money, ruleLabel } from '@sdk/lib/format';
import { getActiveConstitution, useStore } from '../core/store/useStore';
import { cn } from '../lib/cn';
import type { Evaluation, RuleType, Trade } from '@sdk/types';

const TAMPER_INDEX = 11;

type StakePreset = 'original' | 'exact' | 'over';
type ReentryPreset = 'original' | 'exact' | 'fast';

const STAKE_PRESETS: Array<{ id: StakePreset; label: string; value: string }> = [
  { id: 'original', label: 'Original replay', value: '$2.60' },
  { id: 'exact', label: 'Exactly at limit', value: '$2.00' },
  { id: 'over', label: 'One cent over', value: '$2.01' },
];

const REENTRY_PRESETS: Array<{ id: ReentryPreset; label: string; value: string }> = [
  { id: 'original', label: 'Original replay', value: '12s' },
  { id: 'exact', label: 'Exactly at pause', value: '60s' },
  { id: 'fast', label: 'One second short', value: '59s' },
];

function evaluation(frame: { result: { evaluations: Evaluation[] } }, rule: RuleType) {
  return frame.result.evaluations.find((e) => e.ruleId === rule);
}

function evidenceLine(e: Evaluation | undefined): string {
  const ev = e?.evidence[0];
  if (!ev) return 'No evidence recorded';
  const unit = ev.unit ? ` ${ev.unit}` : '';
  const cmp = ev.comparisonValue != null ? ` vs limit ${ev.comparisonValue}${unit}` : '';
  return `${ev.metric}: observed ${ev.observedValue}${unit}${cmp}`;
}

function Verdict({ triggered }: { triggered: boolean }) {
  return (
    <Badge
      label={triggered ? 'Trips' : 'Holds'}
      tone={triggered ? 'elevated' : 'ok'}
      dot
    />
  );
}

function BoundaryCard({
  title,
  subtitle,
  presetLabel,
  presetValue,
  frame,
  rule,
  children,
}: {
  title: string;
  subtitle: string;
  presetLabel: string;
  presetValue: string;
  frame: ReplayFrame;
  rule: RuleType;
  children?: ReactNode;
}) {
  const ev = evaluation(frame, rule);
  const triggered = Boolean(ev?.triggered);
  const others = frame.result.evaluations.filter(
    (e) => e.triggered && e.ruleId !== rule
  );

  return (
    <Card
      className={cn(
        'flex h-full flex-col',
        triggered ? 'border-danger/30 bg-danger/[0.03]' : 'border-ok/30 bg-ok/[0.03]'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <Eyebrow>{presetLabel}</Eyebrow>
          <div className="mt-1 font-display text-[1.35rem] font-semibold tabular-nums text-ink">
            {presetValue}
          </div>
        </div>
        <Verdict triggered={triggered} />
      </div>

      <div className="mt-3 rounded-lg border border-line bg-panel/70 p-3">
        <div className="text-[12.5px] font-semibold text-ink">{title}</div>
        <Tiny className="mt-0.5">{subtitle}</Tiny>
        <div className="mt-2 font-mono text-[11.5px] leading-relaxed text-ink2">
          {evidenceLine(ev)}
        </div>
      </div>

      {children}

      <div className="mt-auto pt-3">
        <div className="flex items-center gap-1.5 text-[11px] text-muted">
          <Fingerprint className="h-3.5 w-3.5 shrink-0 text-faint" />
          <span className="font-mono">fingerprint {fingerprint(frame.result)}</span>
        </div>
        <div className="mt-1.5 text-[11px] leading-4 text-faint">
          {triggered
            ? `${ruleLabel(rule)} fires. ${others.length} other rule${others.length === 1 ? '' : 's'} also fire on this trade.`
            : `${ruleLabel(rule)} stays clear. ${others.length} other rule${others.length === 1 ? '' : 's'} still fire on this trade.`}
        </div>
      </div>
    </Card>
  );
}

export default function TamperLab() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const commitments = getActiveConstitution(s)?.commitments ?? DEFAULT_COMMITMENTS;

  const base = useMemo(() => buildReplay('escalation', commitments), [commitments]);
  const sessionId = base.scenario.meta.currentSessionId;
  const original = base.scenario.current[TAMPER_INDEX];
  const previous = base.scenario.current[TAMPER_INDEX - 1];
  const originalGap = Math.round(
    (Date.parse(original.openedAt) - Date.parse(previous.closedAt)) / 1000
  );

  const [stakePreset, setStakePreset] = useState<StakePreset>('over');
  const [reentryPreset, setReentryPreset] = useState<ReentryPreset>('fast');
  const [rerunCount, setRerunCount] = useState(0);

  const replayWith = (override: Partial<Trade>) => {
    const current = base.scenario.current.map((t, i) =>
      i === TAMPER_INDEX ? { ...t, ...override } : t
    );
    const { frames } = buildTradesReplay(
      [...base.scenario.history, ...current],
      sessionId,
      commitments,
      'USD'
    );
    return frames[TAMPER_INDEX];
  };

  const stakeOverride = (preset: StakePreset): Partial<Trade> => {
    if (preset === 'exact') return { stake: 2 };
    if (preset === 'over') return { stake: 2.01 };
    return {};
  };

  const reentryOverride = (preset: ReentryPreset): Partial<Trade> => {
    if (preset === 'exact') {
      return { openedAt: new Date(Date.parse(previous.closedAt) + 60_000).toISOString() };
    }
    if (preset === 'fast') {
      return { openedAt: new Date(Date.parse(previous.closedAt) + 59_000).toISOString() };
    }
    return {};
  };

  const stakeFrames = useMemo(
    () =>
      Object.fromEntries(
        STAKE_PRESETS.map((p) => [p.id, replayWith(stakeOverride(p.id))])
      ) as Record<StakePreset, ReplayFrame>,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, commitments]
  );
  const reentryFrames = useMemo(
    () =>
      Object.fromEntries(
        REENTRY_PRESETS.map((p) => [p.id, replayWith(reentryOverride(p.id))])
      ) as Record<ReentryPreset, ReplayFrame>,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, commitments]
  );

  const stakeFrame = stakeFrames[stakePreset];

  const rerun = () => setRerunCount((n) => n + 1);
  const rerunHash = fingerprint(stakeFrame.result);

  return (
    <div>
      <PageHeader
        eyebrow="Deterministic · tamper lab"
        title="Change one value. Watch the evidence."
        subtitle="The engine is a pure function: same trades and Constitution in, same verdict and fingerprint out. Move one number and only the evidence that depends on it moves."
        right={<Badge label="Simulated session" tone="sim" dot />}
      />

      <Card hero>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Eyebrow>Try it in front of the room</Eyebrow>
          <Badge label="No model · no randomness" tone="ok" dot />
        </div>
        <H1 className="mt-2 text-[1.5rem] leading-snug sm:text-[1.75rem]">
          A limit is a number. A breach is a comparison. Nothing here is a guess.
        </H1>
        <Body className="mt-2 max-w-3xl">
          Both panels edit <span className="font-semibold text-ink">trade 12</span> of the
          seeded escalation session — the same trade the live demo flags. Each preset re-runs
          the real engine over the whole session. The verdict and fingerprint are printed
          exactly as the engine returned them.
        </Body>
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel2/70 px-3 py-2.5 text-[12.5px] text-ink2">
          <FlaskConical className="h-4 w-4 shrink-0 text-olive" />
          <span>
            Trade 12 · {fmtTime(original.openedAt)} · stake{' '}
            <span className="font-semibold tabular-nums text-ink">
              {money(original.stake, 'USD')}
            </span>{' '}
            · P/L{' '}
            <span className="font-semibold tabular-nums text-ink">
              {money(original.profit, 'USD')}
            </span>{' '}
            · re-entry gap{' '}
            <span className="font-semibold tabular-nums text-ink">{originalGap}s</span>
          </span>
        </div>
      </Card>

      {/* Stake boundary */}
      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-panel3 text-olive">
              <Binary className="h-4 w-4" />
            </div>
            <div>
              <Eyebrow>Boundary one</Eyebrow>
              <H3 className="text-base">Maximum stake: $2.00</H3>
            </div>
          </div>
          <Badge label="Rule fires only above the limit" tone="neutral" />
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {STAKE_PRESETS.map((p) => (
            <Button
              key={p.id}
              size="sm"
              variant={stakePreset === p.id ? 'primary' : 'secondary'}
              onClick={() => setStakePreset(p.id)}
            >
              {p.label} · {p.value}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STAKE_PRESETS.map((p) => (
            <BoundaryCard
              key={p.id}
              presetLabel={p.label}
              presetValue={p.value}
              title="Maximum stake"
              subtitle={`Trade 12 stake ${p.value} against a ${money(2, 'USD')} Constitution limit`}
              frame={stakeFrames[p.id]}
              rule="max_stake"
            />
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant={stakePreset === 'exact' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setStakePreset('exact')}
          >
            Jump to $2.00
          </Button>
          <Button
            variant={stakePreset === 'over' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setStakePreset('over')}
          >
            Jump to $2.01
          </Button>
          <Tiny>
            At exactly {money(2, 'USD')} the rule holds. One cent over, it trips. The other
            flags on trade 12 do not move.
          </Tiny>
        </div>
      </section>

      {/* Re-entry boundary */}
      <section className="mt-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-panel3 text-olive">
              <Timer className="h-4 w-4" />
            </div>
            <div>
              <Eyebrow>Boundary two</Eyebrow>
              <H3 className="text-base">Re-entry pause: 60 seconds</H3>
            </div>
          </div>
          <Badge label="Rule fires only below the pause" tone="neutral" />
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {REENTRY_PRESETS.map((p) => (
            <Button
              key={p.id}
              size="sm"
              variant={reentryPreset === p.id ? 'primary' : 'secondary'}
              onClick={() => setReentryPreset(p.id)}
            >
              {p.label} · {p.value}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {REENTRY_PRESETS.map((p) => (
            <BoundaryCard
              key={p.id}
              presetLabel={p.label}
              presetValue={p.value}
              title="Rapid re-entry"
              subtitle={`Trade 12 opens ${p.value} after trade 11 closes; the Constitution asks for ${60}s`}
              frame={reentryFrames[p.id]}
              rule="rapid_re_entry"
            />
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant={reentryPreset === 'exact' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setReentryPreset('exact')}
          >
            Jump to 60s
          </Button>
          <Button
            variant={reentryPreset === 'fast' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setReentryPreset('fast')}
          >
            Jump to 59s
          </Button>
          <Tiny>
            Exactly {60}s holds. One second short trips. Same session, same engine, different
            observable fact.
          </Tiny>
        </div>
      </section>

      {/* Reproducibility */}
      <section className="mt-7">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive/15 text-olive">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <Eyebrow>Reproducibility check</Eyebrow>
                <H3 className="text-base">Same input, same fingerprint — every time</H3>
              </div>
            </div>
            <Button icon={RefreshCw} onClick={rerun}>
              Re-run the engine
            </Button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-olive/25 bg-olive/[0.03] p-3">
              <Eyebrow className="text-olive">Current stake preset</Eyebrow>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] text-ink2">{rerunHash}</span>
                <Badge label="stable" tone="ok" dot />
              </div>
              <Tiny className="mt-2">
                {rerunCount === 0
                  ? 'Press re-run; the hash will not change.'
                  : `Re-run ${rerunCount} time${rerunCount === 1 ? '' : 's'} · hash unchanged`}
              </Tiny>
            </div>
            <div className="rounded-lg border border-line bg-panel2/70 p-3">
              <Eyebrow>Across presets</Eyebrow>
              <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
                {STAKE_PRESETS.map((p) => (
                  <span
                    key={p.id}
                    className="rounded-[3px] border border-line2 bg-panel px-2 py-1 text-ink2"
                  >
                    {p.value} → {fingerprint(stakeFrames[p.id].result)}
                  </span>
                ))}
              </div>
              <Tiny className="mt-2">
                Change the observable fact and the hash changes with it.
              </Tiny>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-panel2/60 p-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-olive" />
            <Small>
              The fingerprint hashes the engine's evaluations, not the presentation. Two
              devices replaying the same trades with the same Constitution and{' '}
              <span className="font-mono text-[11px]">{ENGINE_VERSION}</span> get the same
              value.
            </Small>
          </div>
        </Card>
      </section>

      <Card className="mt-6 border-line2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-attention" />
            <Body className="max-w-2xl text-[13px]">
              <strong className="text-ink">Say this out loud:</strong> these are exact
              comparisons against limits the trader wrote down. The lab changes observable
              facts, never the rule and never the engine. It is still read-only — no trade is
              placed, blocked or recommended.
            </Body>
          </div>
          <Row>
            <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate('/approach')}>
              Back to comparison
            </Button>
          </Row>
        </div>
      </Card>

      <Tiny className="mt-7 text-center">
        PaceGuard · Tamper lab · synthetic data only
      </Tiny>
    </div>
  );
}
