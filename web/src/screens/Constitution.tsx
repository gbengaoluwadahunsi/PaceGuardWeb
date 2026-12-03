import { useNavigate } from 'react-router-dom';
import { ChevronRight, Plus, ShieldCheck } from 'lucide-react';
import {
  Badge,
  Body,
  Button,
  Card,
  EmptyState,
  Eyebrow,
  H1,
  ListRow,
  Mono,
  PageHeader,
  Row,
  Small,
  Tiny,
} from '../components/ui';
import { getActiveConstitution, useStore } from '../core/store/useStore';
import { isCoreCommitment, ruleMeta } from '../core/data/constitution';
import { fmtDate, fmtDateTime, money, round2 } from '../core/lib/format';
import type { Rule } from '../core/types';

function RuleCard({
  rule,
  currency,
  stakeUnit,
}: {
  rule: Rule;
  currency: string;
  stakeUnit?: string;
}) {
  const m = ruleMeta(rule, currency, stakeUnit);
  return (
    <div className="rounded-2xl border border-line bg-panel p-4 shadow-[var(--shadow-card)]">
      <div className="text-[10.5px] font-bold uppercase leading-4 tracking-[0.12em] text-muted">
        {m.label}
      </div>
      <div className="mt-1.5 font-display text-2xl font-extrabold tracking-[-0.02em] tabular-nums text-ink">
        {m.value}
      </div>
      <div className="mt-1 text-[12px] leading-4 text-muted">{m.note}</div>
    </div>
  );
}

export default function Constitution() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const active = getActiveConstitution(s);
  const a = s.analysis;

  if (!active) {
    return (
      <div>
        <PageHeader title="Constitution" subtitle="The commitment layer." />
        <EmptyState
          icon={ShieldCheck}
          title="No active Constitution"
          text="A Trading Constitution is your deliberate pre-session agreement: limits, rules, pause conditions and intentions."
          action={
            <Button icon={ShieldCheck} onClick={() => navigate('/constitution/build')}>
              Create my Constitution
            </Button>
          }
        />
      </div>
    );
  }

  const adherence =
    a?.summary?.adherenceRate != null ? Math.round(a.summary.adherenceRate * 100) + '%' : '—';
  const history = s.constitutions.slice().sort((x, y) => y.version - x.version);
  const stakeUnit = s.deriv?.platform === 'mt5' ? 'lots' : undefined;
  const coreRules = active.rules.filter((r) => isCoreCommitment(r.type));
  const patternRules = active.rules.filter((r) => !isCoreCommitment(r.type));
  const maxStakeText =
    stakeUnit === 'lots'
      ? `${round2(active.commitments.maxStake)} lots`
      : money(active.commitments.maxStake, s.profile.currency);

  return (
    <div>
      <PageHeader
        title="Constitution"
        subtitle="The commitment layer."
        right={
          <div className="flex items-center gap-2">
            <Badge label="Active" tone="ok" dot />
            <Button
              size="sm"
              icon={Plus}
              onClick={() => navigate('/constitution/build?from=active')}
            >
              Build new version
            </Button>
          </div>
        }
      />

      <Card hero>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Eyebrow>Active Constitution · version {active.version}</Eyebrow>
            <H1 className="mt-1.5 text-[1.9rem]">{active.name}</H1>
            {active.intent ? (
              <Body className="mt-1.5 italic">“{active.intent}”</Body>
            ) : null}
            <Small className="mt-1.5">
              Activated {fmtDateTime(active.activatedAt)} · {coreRules.length} commitments ·{' '}
              {patternRules.length} automatic checks · {adherence} met this session
            </Small>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate('/home')}
          >
            Back to Home
          </Button>
        </div>
      </Card>

      <section className="mt-5">
        <Eyebrow>Your {coreRules.length} commitments</Eyebrow>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {coreRules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              currency={s.profile.currency}
              stakeUnit={stakeUnit}
            />
          ))}
        </div>
      </section>

      <section className="mt-6">
        <Eyebrow>{patternRules.length} automatic checks</Eyebrow>
        <Small className="mt-1">
          Observed against your own baseline. These are context only and never count as
          breaches of your commitments.
        </Small>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {patternRules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              currency={s.profile.currency}
              stakeUnit={stakeUnit}
            />
          ))}
        </div>
      </section>

      <Row className="mt-4">
        <Button icon={ShieldCheck} onClick={() => navigate('/constitution/build?from=active')}>
          Build a new version
        </Button>
        <Button variant="secondary" onClick={() => navigate('/home')}>
          Back to Home
        </Button>
      </Row>

      <section className="mt-7">
        <h3 className="font-display text-xl font-semibold text-ink">Version history</h3>
        <div className="mt-2.5 space-y-2">
          {history.map((c) => (
            <ListRow
              key={c.id}
              icon={ShieldCheck}
              title={`Version ${c.version}`}
              subtitle={`${c.name} · activated ${fmtDate(c.activatedAt)}`}
              right={
                <Badge
                  label={c.status === 'active' ? 'Active' : 'Archived'}
                  tone={c.status === 'active' ? 'ok' : 'neutral'}
                />
              }
            />
          ))}
        </div>
        <Tiny className="mt-2.5">
          Past behavioural events stay linked to the Constitution version that was active when
          they were detected.
        </Tiny>
      </section>

      <Card className="mt-5">
        <Eyebrow>Default risk profile</Eyebrow>
        <Mono className="mt-1.5 block text-[14px]">
          {maxStakeText} {stakeUnit === 'lots' ? 'max volume' : 'max stake'} ·{' '}
          {money(active.commitments.dailyLossLimit, s.profile.currency)} daily loss limit
        </Mono>
      </Card>

      <button
        onClick={() => navigate('/demo')}
        className="mt-4 flex w-full items-center justify-between rounded-2xl border border-line bg-panel p-4 text-left text-[13px] font-semibold text-muted shadow-[var(--shadow-card)] transition hover:border-line2 hover:text-ink"
      >
        Replay a session against this Constitution
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
