import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Check, Pause } from 'lucide-react';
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
  RowBetween,
  Small,
  TextArea,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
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
} from '../core/lib/format';
import type { Severity } from '../core/types';

function severityClass(sev: Severity): string {
  if (sev === 'critical' || sev === 'elevated') return 'border-l-danger';
  if (sev === 'attention') return 'border-l-attention';
  return 'border-l-info';
}

export default function EventDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const s = useStore((x) => x.state);
  const acknowledgeEvent = useStore((x) => x.acknowledgeEvent);
  const startCooldown = useStore((x) => x.startCooldown);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reflection, setReflection] = useState('');
  const [minutes, setMinutes] = useState(10);

  const event = id ? getEventById(s, id) : null;

  useEffect(() => {
    setReflection('');
  }, [event?.id]);

  if (!event) {
    return (
      <div>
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

  const handleAck = () => {
    if (!event.id) return;
    acknowledgeEvent(event.id, reflection);
    setSheetOpen(false);
    toast('Acknowledged — your response is saved.');
  };

  const handleCooldown = () => {
    if (!event.id) return;
    acknowledgeEvent(event.id, reflection);
    startCooldown(minutes, 'Voluntary pause from a behavioural prompt', event.id);
    setSheetOpen(false);
    toast(`A ${minutes}-minute pause started.`);
    navigate('/cooldown');
  };

  return (
    <div>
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

        {event.reflection ? (
          <Card flat className="mt-2.5 border-line">
            <Eyebrow>Suggested reflection</Eyebrow>
            <Body className="mt-1">{event.reflection}</Body>
          </Card>
        ) : null}

        {event.acknowledgedAt ? (
          <Card flat className="mt-2.5 border-ok/35">
            <Eyebrow className="text-ok">Acknowledged</Eyebrow>
            <Small className="mt-1">
              {fmtDateTime(event.acknowledgedAt)}
              {event.reflectionResponse ? ` · “${event.reflectionResponse}”` : ''}
            </Small>
          </Card>
        ) : (
          <Row className="mt-3.5">
            <Button icon={Check} onClick={() => setSheetOpen(true)}>
              Acknowledge / reflect
            </Button>
            <Button variant="secondary" icon={Pause} onClick={() => setSheetOpen(true)}>
              Take a pause
            </Button>
          </Row>
        )}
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

      {sheetOpen ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-lg rounded-t-3xl border border-line2 bg-panel p-5 shadow-2xl sm:rounded-3xl">
            <RowBetween>
              <div>
                <Eyebrow>Reflect</Eyebrow>
                <H3 className="mt-1">{event.reflection || 'What did you notice?'}</H3>
              </div>
              <button
                onClick={() => setSheetOpen(false)}
                className="text-sm text-muted hover:text-ink"
              >
                Close
              </button>
            </RowBetween>
            <Small className="mt-1.5">
              A short note is optional. It is saved on this device with the event.
            </Small>
            <TextArea
              className="mt-3"
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="I noticed I re-entered quickly after a loss because I wanted to recover it."
              maxLength={400}
            />
            <div className="mt-3 flex items-center gap-2">
              <span className="text-[12px] text-muted">Pause length</span>
              {[5, 10, 15].map((m) => (
                <button
                  key={m}
                  onClick={() => setMinutes(m)}
                  className={
                    minutes === m
                      ? 'rounded-lg bg-olive px-2.5 py-1 text-[12px] font-bold text-onolive'
                      : 'rounded-lg border border-line2 bg-panel3 px-2.5 py-1 text-[12px] font-semibold text-ink'
                  }
                >
                  {m}m
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Button className="flex-1" icon={Check} onClick={handleAck}>
                Acknowledge
              </Button>
              <Button variant="secondary" className="flex-1" icon={Pause} onClick={handleCooldown}>
                Start {minutes}-minute pause
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
