import { useNavigate } from 'react-router-dom';
import { LineChart as LineChartIcon } from 'lucide-react';
import { LineChart, RiskProfileChart } from '../components/charts';
import {
  Badge,
  Body,
  Button,
  Card,
  EmptyState,
  Eyebrow,
  H3,
  MetricLine,
  ProgressRing,
  Meter,
  PageHeader,
  Small,
  Tiny,
} from '../components/ui';
import {
  getActiveConstitution,
  getLatestSessionId,
  getSessionTrades,
  useStore,
} from '../core/store/useStore';
import {
  confidenceLabel,
  insightLabel,
  insightTone,
  money,
  riskLabel,
  ruleLabel,
  round2,
} from '../core/lib/format';

export default function Insights() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const a = s.analysis;
  const active = getActiveConstitution(s);

  if (!a) {
    return (
      <div>
        <PageHeader title="Insights" subtitle="Evidence before interpretation." />
        <EmptyState
          icon={LineChartIcon}
          title="Nothing to interpret yet"
          text="Run a sample scenario or connect an account. Insights appear only when there is enough observable activity to compare with a baseline."
          action={
            <Button size="sm" onClick={() => navigate('/connect')}>
              Run sample scenario
            </Button>
          }
        />
      </div>
    );
  }

  const f = a.features;
  const b = a.baseline;
  const maxStake = active?.commitments.maxStake ?? 2;
  const stakeUnit = s.deriv?.platform === 'mt5' ? 'lots' : undefined;
  const stakeText = (n: number) =>
    stakeUnit === 'lots' ? `${round2(n)} lots` : money(n, s.profile.currency);
  const level = Math.max(0, Math.min(1, f.stakeMedian / Math.max(maxStake, 0.01)));
  const risk = riskLabel(maxStake);
  const latestSessionId = getLatestSessionId(s);
  const sessionTrades = latestSessionId
    ? getSessionTrades(s, latestSessionId)
        .slice()
        .sort((x, y) => new Date(x.openedAt).getTime() - new Date(y.openedAt).getTime())
    : [];
  const stakeSeries = sessionTrades.map((t) => t.stake);

  return (
    <div>
      <PageHeader
        title="Insights"
        subtitle="Evidence before interpretation."
        right={s.simulator.scenario ? <Badge label="Simulated" tone="sim" /> : undefined}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card hero className="lg:col-span-7">
          <Eyebrow>Behavioural profile</Eyebrow>
          <div className="mt-1.5 font-display text-[1.5rem] font-bold text-ink">{risk.label}</div>
          <Body className="mt-1">{risk.desc}</Body>
          <RiskProfileChart level={level} />
          <div className="mt-2 flex flex-wrap gap-4">
            <span className="flex items-center gap-1.5 text-[12.5px] text-muted">
              <span className="h-2.5 w-2.5 rounded-full bg-olive" /> Potential profit
            </span>
            <span className="flex items-center gap-1.5 text-[12.5px] text-muted">
              <span className="h-2.5 w-2.5 rounded-full bg-gold" /> Potential risk
            </span>
          </div>
          <Tiny className="mt-2">
            Illustrative only. PaceGuard does not predict outcomes or recommend a risk level.
          </Tiny>
        </Card>

        <Card className="lg:col-span-5">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <Eyebrow>Your baseline</Eyebrow>
              <H3 className="mt-1">
                {b.status === 'ready' ? `${b.sampleCount} trades observed` : 'Still building'}
              </H3>
              <Small>
                {b.status === 'ready'
                  ? `${b.quality} data quality · ${b.featureVersion}`
                  : `${b.sampleCount} of ${b.minSample} trades needed`}
              </Small>
            </div>
            <ProgressRing progress={Math.min(1, b.sampleCount / Math.max(b.minSample, 1))} size={82} stroke={7}>
              <span className="font-display text-lg font-bold tabular-nums text-ink">{b.sampleCount}</span>
              <span className="text-[9px] font-semibold text-muted">trades</span>
            </ProgressRing>
          </div>
          <Meter pct={Math.min(100, (b.sampleCount / Math.max(b.minSample, 1)) * 100)} />
          <div className="mt-3">
            <MetricLine
              k={stakeUnit === 'lots' ? 'Median volume' : 'Median stake'}
              v={b.stakeMedian != null ? stakeText(b.stakeMedian) : '—'}
            />
            <MetricLine
              k="Median gap between trades"
              v={b.intervalMedianSeconds != null ? `${Math.round(b.intervalMedianSeconds)}s` : '—'}
            />
            <MetricLine
              k="Baseline frequency"
              v={b.frequencyPerHour != null ? `${b.frequencyPerHour.toFixed(1)} / hour` : '—'}
            />
            <MetricLine
              k="Confidence"
              v={
                a.summary.topEvaluation
                  ? confidenceLabel(a.summary.topEvaluation.confidence)
                  : 'Not assessed'
              }
            />
          </div>
          <Tiny className="mt-2">
            Built only from your own eligible trades — never compared with other users.
          </Tiny>
        </Card>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {stakeSeries.length > 1 ? (
          <Card className="lg:col-span-7">
            <Eyebrow>Session stake trend</Eyebrow>
            <H3 className="mt-1">Stake per trade</H3>
            <LineChart
              values={stakeSeries}
              baseline={b.stakeMedian ?? null}
              label="Stake per trade in the latest session, compared with your baseline median"
            />
            <Tiny className="mt-1.5">
              The dashed line is your baseline median stake. Movement above it is context, not
              a conclusion.
            </Tiny>
          </Card>
        ) : null}

        <Card className={stakeSeries.length > 1 ? 'lg:col-span-5' : 'lg:col-span-12'}>
          <Eyebrow>Patterns this session</Eyebrow>
          <H3 className="mt-1">Risks, trends and positive patterns</H3>
          <div className="mt-3">
            <MetricLine k="Risk breaches" v={String(a.summary.breachCount ?? 0)} />
            <MetricLine k="Trends vs your baseline" v={String(a.summary.trendCount ?? 0)} />
            <MetricLine k="Positive patterns" v={String(a.summary.positiveCount ?? 0)} />
          </div>
          <Tiny className="mt-3">
            Trends and positive patterns are observational. They do not change your breach count
            or behavioural state.
          </Tiny>
        </Card>
      </div>

      <section className="mt-7">
        <H3>Commitments, trends & patterns</H3>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {a.evaluations.map((ev) => {
            const first = ev.evidence[0];
            return (
              <div
                key={ev.ruleId}
                className="flex flex-col justify-between rounded-2xl border border-line bg-panel p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 text-[13.5px] font-bold text-ink">
                    {ruleLabel(ev.ruleId)}
                  </div>
                  <Badge
                    label={
                      ev.triggered
                        ? insightLabel(ev)
                        : ev.status === 'insufficient_data'
                          ? 'Building'
                          : ev.kind === 'positive'
                            ? 'No pattern'
                            : ev.kind === 'trend'
                              ? 'At baseline'
                              : 'Met'
                    }
                    tone={
                      ev.triggered
                        ? insightTone(ev)
                        : ev.status === 'insufficient_data'
                          ? 'neutral'
                          : ev.kind === 'positive'
                            ? 'neutral'
                            : 'ok'
                    }
                    dot={ev.triggered && ev.kind !== 'positive'}
                  />
                </div>
                {ev.triggered && ev.message ? (
                  <Small className="mt-1">{ev.message}</Small>
                ) : ev.status === 'insufficient_data' ? (
                  <Small className="mt-1">
                    More activity is needed before this commitment can be evaluated fairly.
                  </Small>
                ) : ev.kind === 'positive' ? (
                  <Small className="mt-1">
                    No steady-after-wins pattern detected yet.
                  </Small>
                ) : ev.kind === 'trend' ? (
                  <Small className="mt-1">
                    Current activity is close to your own baseline.
                  </Small>
                ) : (
                  <Small className="mt-1">
                    Observable activity is within this commitment.
                  </Small>
                )}
                {first ? (
                  <MetricLine
                    k={first.metric}
                    v={`${String(first.observedValue ?? '—')}${first.unit ? ' ' + first.unit : ''}`}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <Card className="mt-5">
        <Eyebrow>What this is not</Eyebrow>
        <Body className="mt-1.5">
          PaceGuard does not place, block or recommend trades. It does not infer emotion,
          diagnose a condition, or treat a pattern as proof of harm. Every insight shows the
          evidence, its confidence, and the rule version — so traders can reflect and brokers
          can report.
        </Body>
      </Card>
    </div>
  );
}
