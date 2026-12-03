import { useParams } from 'react-router-dom';
import { Activity } from 'lucide-react';
import {
  Badge,
  Body,
  Card,
  EmptyState,
  Eyebrow,
  Fact,
  H1,
  H3,
  MetricLine,
  Small,
  Tiny,
} from '../components/ui';
import { EventCard } from '../components/EventCard';
import {
  getEventsForTrade,
  getSessionTrades,
  getTradeById,
  useStore,
} from '../core/store/useStore';
import { fmtDateTime, fmtDur, fmtTime, money } from '../core/lib/format';

export default function TradeDetail() {
  const { id } = useParams();
  const s = useStore((x) => x.state);
  const trade = id ? getTradeById(s, id) : null;

  if (!trade) {
    return (
      <EmptyState
        icon={Activity}
        title="Trade not found"
        text="It may have been cleared when the session was reset."
      />
    );
  }

  const sessionTrades = getSessionTrades(s, trade.sessionId)
    .slice()
    .sort((x, y) => new Date(x.openedAt).getTime() - new Date(y.openedAt).getTime());
  const idx = sessionTrades.findIndex((x) => x.id === trade.id);
  const prev = idx > 0 ? sessionTrades[idx - 1] : null;
  const next = idx > -1 && idx < sessionTrades.length - 1 ? sessionTrades[idx + 1] : null;
  const events = getEventsForTrade(s, trade.id);
  const tone = trade.outcome === 'win' ? 'ok' : trade.outcome === 'loss' ? 'elevated' : 'neutral';

  return (
    <div>
      <Card hero>
        <div className="flex items-center justify-between gap-2.5">
          <Eyebrow>Trade detail</Eyebrow>
          <Badge label={trade.outcome.replace('_', ' ')} tone={tone} />
        </div>
        <H1 className="mt-1.5 text-[1.8rem]">{money(trade.profit, trade.currency)}</H1>
        <Small>{trade.providerContractId || trade.id}</Small>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <Fact k="Stake" v={money(trade.stake, trade.currency)} />
          <Fact k="Payout" v={money(trade.payout, trade.currency)} />
          <Fact k="Profit" v={money(trade.profit, trade.currency)} />
          <Fact k="Outcome" v={trade.outcome.replace('_', ' ')} />
          <Fact k="Opened" v={fmtDateTime(trade.openedAt)} />
          <Fact k="Closed" v={trade.closedAt ? fmtDateTime(trade.closedAt) : '—'} />
          <Fact k="Source" v={trade.simulated ? 'Simulated (labelled)' : 'Live'} />
          <Fact k="Session" v={trade.sessionId} />
        </div>

        <Card flat className="mt-3.5 border-line">
          <Eyebrow>Sequence context</Eyebrow>
          <div className="mt-1.5">
            <MetricLine
              k="Previous trade"
              v={prev ? `${fmtTime(prev.openedAt)} · ${money(prev.stake, prev.currency)}` : '—'}
            />
            <MetricLine
              k="Next trade"
              v={next ? `${fmtTime(next.openedAt)} · ${money(next.stake, next.currency)}` : '—'}
            />
            <MetricLine
              k="Gap from previous"
              v={
                prev
                  ? fmtDur(
                      (new Date(trade.openedAt).getTime() - new Date(prev.openedAt).getTime()) /
                        1000
                    )
                  : '—'
              }
            />
          </div>
        </Card>

        <Tiny className="mt-2.5">
          Financial values are stored as normalised decimals. A trade and an account
          transaction are treated as separate concepts in the data model.
        </Tiny>
      </Card>

      <section className="mt-6">
        <H3 className="mb-2.5">Linked behavioural events</H3>
        <div className="space-y-2">
          {events.length ? (
            events.map((e) => <EventCard key={e.id || e.dedupeKey} event={e} />)
          ) : (
            <Body className="text-muted">No behavioural events reference this trade.</Body>
          )}
        </div>
      </section>
    </div>
  );
}
