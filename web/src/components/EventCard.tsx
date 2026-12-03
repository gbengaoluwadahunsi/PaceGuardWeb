import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, Sparkles, TrendingUp } from 'lucide-react';
import type { BehaviouralEvent } from '../core/types';
import { insightLabel, insightTone, ruleLabel, timeAgo } from '../core/lib/format';
import { Badge } from './ui';

export function EventCard({ event }: { event: BehaviouralEvent }) {
  const navigate = useNavigate();
  const tone = insightTone(event);
  const positive = event.kind === 'positive';
  const trend = event.kind === 'trend';
  const Icon = positive ? Sparkles : trend ? TrendingUp : AlertCircle;

  return (
    <button
      onClick={() => event.id && navigate(`/event/${event.id}`)}
      className="group w-full rounded-2xl border border-line bg-panel p-4 text-left shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-[1px] hover:border-line2"
    >
      <div className="flex items-start gap-3">
        <div
          className={
            positive
              ? 'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ok/35 bg-ok/10 text-ok'
              : trend
                ? 'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-info/35 bg-info/10 text-info'
                : 'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-danger/35 bg-danger/10 text-danger'
          }
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="text-[13.5px] font-bold text-ink">
              {event.title || ruleLabel(event.ruleId)}
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-faint transition group-hover:text-ink" />
          </div>
          <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted">
            {event.message}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge label={insightLabel(event)} tone={tone} dot={!positive} />
            <span className="text-[11px] text-faint">{timeAgo(event.detectedAt)}</span>
          </div>
        </div>
      </div>
    </button>
  );
}
