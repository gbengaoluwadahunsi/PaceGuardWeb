import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity as ActivityIcon } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Segmented,
  Small,
  Stat,
  Tiny,
} from '../components/ui';
import { TradeRow } from '../components/TradeRow';
import { useStore } from '../core/store/useStore';
import { fmtDur, money } from '../core/lib/format';

type Filter = 'all' | 'wins' | 'losses';

export default function Activity() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const [filter, setFilter] = useState<Filter>('all');

  const f = s.analysis?.features ?? null;
  let trades = s.trades
    .slice()
    .sort((x, y) => new Date(y.openedAt).getTime() - new Date(x.openedAt).getTime());
  if (filter === 'wins') trades = trades.filter((t) => t.outcome === 'win');
  if (filter === 'losses') trades = trades.filter((t) => t.outcome === 'loss');

  return (
    <div>
      <PageHeader
        title="Activity"
        subtitle="Chronological, normalised events from the labelled simulator."
        right={s.simulator.scenario ? <Badge label="Simulated" tone="sim" /> : undefined}
      />

      {f ? (
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Trades" value={String(f.eligibleCount)} />
          <Stat
            label="Net"
            value={money(f.netProfit)}
            tone={f.netProfit < 0 ? 'attention' : 'ok'}
          />
          <Stat label="Duration" value={fmtDur(f.sessionDurationMinutes * 60)} />
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented<Filter>
          options={[
            { value: 'all', label: 'All' },
            { value: 'wins', label: 'Wins' },
            { value: 'losses', label: 'Losses' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <Small className="tabular-nums">
          {trades.length} trade{trades.length === 1 ? '' : 's'} shown
        </Small>
      </div>

      <div className="mt-4 space-y-1.5">
        {trades.length ? (
          trades.map((t) => <TradeRow key={t.id} trade={t} />)
        ) : (
          <EmptyState
            icon={ActivityIcon}
            title="No trades in this view"
            text="Run a sample scenario from Home to populate activity."
            action={
              <Button size="sm" variant="secondary" onClick={() => navigate('/home')}>
                Go to Home
              </Button>
            }
          />
        )}
      </div>

      {trades.length ? (
        <Tiny className="mt-4 text-center">
          Every simulated trade is labelled. Live and simulated data are never silently mixed.
        </Tiny>
      ) : null}
    </div>
  );
}
