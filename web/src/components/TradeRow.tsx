import { useNavigate } from 'react-router-dom';
import type { Trade } from '../core/types';
import { fmtTime, money } from '../core/lib/format';

export function TradeRow({ trade }: { trade: Trade }) {
  const navigate = useNavigate();
  const win = trade.outcome === 'win';
  const loss = trade.outcome === 'loss';
  const label = win ? 'WIN' : loss ? 'LOSS' : 'EVEN';

  return (
    <button
      onClick={() => navigate(`/trade/${trade.id}`)}
      className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel px-4 py-2.5 text-left shadow-[var(--shadow-card)] transition duration-150 hover:border-line2"
    >
      <span className="w-11 shrink-0 whitespace-nowrap text-[11px] tabular-nums text-faint">
        {fmtTime(trade.openedAt)}
      </span>
      <span
        className={
          win
            ? 'rounded-full bg-ok/15 px-2 py-0.5 text-[10px] font-bold text-ok'
            : loss
              ? 'rounded-full bg-danger/15 px-2 py-0.5 text-[10px] font-bold text-danger'
              : 'rounded-full bg-panel3 px-2 py-0.5 text-[10px] font-bold text-muted'
        }
      >
        {label}
      </span>
      <span className="flex-1 text-[13px] tabular-nums text-ink2">
        stake {money(trade.stake, trade.currency)}
      </span>
      <span
        className={
          trade.profit < 0
            ? 'text-[13px] font-bold tabular-nums text-danger'
            : 'text-[13px] font-bold tabular-nums text-ok'
        }
      >
        {trade.profit >= 0 ? '+' : ''}
        {money(trade.profit, trade.currency)}
      </span>
    </button>
  );
}
