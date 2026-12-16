import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import {
  Badge,
  Body,
  Card,
  Chip,
  EmptyState,
  Eyebrow,
  H1,
  H3,
  Row,
  RowBetween,
  Small,
  Tiny,
} from '../components/ui';
import { TradeRow } from '../components/TradeRow';
import {
  getActiveConstitution,
  getEventById,
  getTradeById,
  useStore,
} from '../core/store/useStore';
import {
  confidenceLabel,
  fmtDateTime,
  insightLabel,
  insightTone,
  levelLabel,
  qualityLabel,
  ruleLabel,
} from '@sdk/lib/format';
import { CALIBRATION_SOURCE, calibrationFor } from '@sdk/lib/calibration';
import type { Severity } from '@sdk/types';

function severityClass(sev: Severity): string {
  if (sev === 'critical' || sev === 'elevated') return 'border-l-danger';
  if (sev === 'attention') return 'border-l-attention';
  return 'border-l-info';
}

export default function EventDetail() {
  const { id } = useParams();
  const s = useStore((x) => x.state);
  const event = id ? getEventById(s, id) : null;

  if (!event) {
    return (
      <div>
        <Link
          to="/demo"
          className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted transition hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to live session
        </Link>
        <EmptyState
          icon={AlertCircle}
          title="Insight not found"
          text="It may have been cleared when the session was reset."
        />
      </div>
    );
  }

  const a = s.analysis;
  const active = getActiveConstitution(s);
  const related = (event.relatedTradeIds || [])
    .map((tid) => getTradeById(s, tid))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const win =
    a?.baseline?.status === 'ready'
      ? `${fmtDateTime(a.baseline.windowStart)} → ${fmtDateTime(a.baseline.windowEnd)} · ${a.baseline.sampleCount} baseline trades`
      : 'Baseline still building';
  const calibration =
    (event.kind ?? 'risk') === 'risk' ? calibrationFor(event.ruleId) : null;

  return (
    <div>
      <Link
        to="/demo"
        className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted transition hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to live session
      </Link>
      <Card
        hero
        className={`border-l-[3px] ${
          event.kind === 'positive'
            ? 'border-l-ok'
            : event.kind === 'trend'
              ? 'border-l-info'
              : severityClass(event.severity)
        }`}
      >
        <RowBetween>
          <Eyebrow>Behavioural event</Eyebrow>
          <Badge label={insightLabel(event)} tone={insightTone(event)} dot />
        </RowBetween>
        <H1 className="mt-2 text-[1.8rem]">{event.title || ruleLabel(event.ruleId)}</H1>
        <Body className="mt-1.5">{event.message}</Body>

        <Row className="mt-3">
          <Chip label={`${confidenceLabel(event.confidence)} confidence`} />
          <Chip label={`${qualityLabel(event.dataQuality)} data`} />
          <Chip label={levelLabel(event.interventionLevel)} />
        </Row>

        <div className="mt-5">
          <H3>Evidence</H3>
          <div className="mt-2 space-y-2">
            {event.evidence.length ? (
              event.evidence.map((x, i) => (
                <div key={`${x.metric}-${i}`} className="rounded-xl border border-line bg-panel2 p-3">
                  <div className="text-[12px] font-semibold text-muted">{x.metric}</div>
                  <div className="mt-1 font-display text-base font-bold text-ink">
                    {String(x.observedValue ?? '—')}
                    {x.unit ? ' ' + x.unit : ''}
                    {x.comparisonValue != null ? (
                      <span className="text-[12px] font-semibold text-muted">
                        {' '}
                        vs {String(x.comparisonValue)}
                        {x.unit ? ' ' + x.unit : ''}
                      </span>
                    ) : null}
                  </div>
                  {x.explanation ? (
                    <div className="mt-1 text-[11.5px] leading-4 text-faint">{x.explanation}</div>
                  ) : null}
                </div>
              ))
            ) : (
              <Small>No evidence recorded.</Small>
            )}
          </div>
        </div>

        <Card flat className="mt-3.5 border-line">
          <Eyebrow>Comparison window</Eyebrow>
          <Small className="mt-1">{win}</Small>
          <Tiny className="mt-1.5">
            Rule {event.ruleId} · {event.ruleVersion} · engine {event.engineVersion}
            {active ? ` · Constitution v${active.version}` : ''}
          </Tiny>
        </Card>

        {calibration ? (
          <Card flat className="mt-2.5 border-line">
            <Eyebrow>Calibration (simulated benchmark)</Eyebrow>
            <Small className="mt-1">
              Evaluated alone on {CALIBRATION_SOURCE}, this rule&apos;s alerts fell inside a
              simulated breach episode{' '}
              {Math.round(calibration.alertPrecision * 100)}% of the time (
              {calibration.falseAlertsPer100Steady.toFixed(2)} false alerts per 100 steady
              trades).
            </Small>
            <Small className="mt-1">{calibration.note}</Small>
            <Tiny className="mt-1.5">
              Simulated data only. This measures detection of simulated episodes in the
              research benchmark, not your account.
            </Tiny>
          </Card>
        ) : null}

        {event.reflection ? (
          <Card flat className="mt-2.5 border-line">
            <Eyebrow>Suggested reflection</Eyebrow>
            <Body className="mt-1">{event.reflection}</Body>
          </Card>
        ) : null}
      </Card>

      {related.length ? (
        <section className="mt-6">
          <H3 className="mb-2.5">Related activity</H3>
          <div className="space-y-1.5">
            {related.map((t) => (
              <TradeRow key={t.id} trade={t} />
            ))}
          </div>
        </section>
      ) : null}

      <Tiny className="mt-5">
        PaceGuard describes observable behaviour and its uncertainty. It does not infer
        emotion, diagnose a condition, or predict outcomes.
      </Tiny>
    </div>
  );
}
