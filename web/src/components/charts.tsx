import { useId } from 'react';
import type { PauseWhatIf } from '../core/replay';

const COLORS = {
  olive: 'var(--color-olive)',
  gold: 'var(--color-gold)',
  cream: 'var(--color-panel)',
  muted: 'var(--color-muted)',
  faint: 'var(--color-faint)',
  line: 'var(--color-line)',
  line2: 'var(--color-line2)',
  line3: 'var(--color-line3)',
  danger: 'var(--color-danger)',
  bg: 'var(--color-bg)',
};

export function LineChart({
  values,
  baseline,
  height = 170,
  label = 'Trend chart',
}: {
  values: number[];
  baseline?: number | null;
  height?: number;
  label?: string;
}) {
  const gid = useId().replace(/:/g, '');
  const clean = (values || []).filter((v) => Number.isFinite(v));
  if (!clean.length) return null;

  const W = 720;
  const H = height;
  const padL = 10;
  const padR = 10;
  const padT = 16;
  const padB = 16;
  const extra = baseline != null && Number.isFinite(baseline) ? [baseline] : [];
  const min = Math.min(...clean, ...extra);
  const max = Math.max(...clean, ...extra);
  const lo = min === max ? min - Math.abs(min || 1) * 0.1 - 0.5 : min;
  const hi = min === max ? max + Math.abs(max || 1) * 0.1 + 0.5 : max;
  const span = hi - lo || 1;
  const x = (i: number) =>
    padL +
    (clean.length === 1
      ? (W - padL - padR) / 2
      : (i / (clean.length - 1)) * (W - padL - padR));
  const y = (v: number) => padT + (1 - (v - lo) / span) * (H - padT - padB);
  const pts = clean.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const area =
    `M${x(0).toFixed(1)},${H - padB} L` +
    pts.join(' L') +
    ` L${x(clean.length - 1).toFixed(1)},${H - padB} Z`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-3 h-auto w-full"
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={COLORS.olive} stopOpacity="0.3" />
          <stop offset="1" stopColor={COLORS.olive} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3].map((gi) => {
        const gy = padT + (gi * (H - padT - padB)) / 3;
        return (
          <line key={gi} x1={padL} y1={gy} x2={W - padR} y2={gy} stroke={COLORS.line} strokeWidth={1} />
        );
      })}
      <path d={area} fill={`url(#${gid})`} />
      {baseline != null && Number.isFinite(baseline) ? (
        <>
          <line
            x1={padL}
            y1={y(baseline)}
            x2={W - padR}
            y2={y(baseline)}
            stroke={COLORS.muted}
            strokeWidth={1.5}
            strokeDasharray="4 5"
          />
          <text x={W - padR} y={y(baseline) - 6} fill={COLORS.faint} fontSize={9} textAnchor="end">
            baseline
          </text>
        </>
      ) : null}
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke={COLORS.olive}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {clean.length <= 26
        ? clean.map((v, i) => (
            <circle
              key={i}
              cx={x(i)}
              cy={y(v)}
              r={3}
              fill={COLORS.cream}
              stroke={COLORS.olive}
              strokeWidth={2}
            />
          ))
        : null}
    </svg>
  );
}

export function RiskProfileChart({ level }: { level: number }) {
  const W = 720;
  const H = 200;
  const pad = 26;
  const clamped = Math.max(0, Math.min(1, level));

  const curve = (fn: (t: number) => number) => {
    const out: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      out.push(
        `${(pad + t * (W - pad * 2)).toFixed(1)},${(H - pad - fn(t) * (H - pad * 2)).toFixed(1)}`
      );
    }
    return out.join(' ');
  };

  const profit = curve((t) => 0.18 + 0.52 * t);
  const risk = curve((t) => 0.1 + 0.78 * Math.pow(t, 1.4));
  const mx = pad + clamped * (W - pad * 2);
  const myProfit = H - pad - (0.18 + 0.52 * clamped) * (H - pad * 2);
  const myRisk = H - pad - (0.1 + 0.78 * Math.pow(clamped, 1.4)) * (H - pad * 2);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-2 h-auto w-full"
      role="img"
      aria-label="Potential profit and potential risk curves"
    >
      <polyline points={risk} fill="none" stroke={COLORS.gold} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={profit} fill="none" stroke={COLORS.olive} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <line x1={mx} y1={pad} x2={mx} y2={H - pad} stroke={COLORS.line2} strokeWidth={1} strokeDasharray="3 4" />
      <circle cx={mx} cy={myProfit} r={5} fill={COLORS.cream} stroke={COLORS.olive} strokeWidth={2.5} />
      <circle cx={mx} cy={myRisk} r={5} fill={COLORS.cream} stroke={COLORS.gold} strokeWidth={2.5} />
    </svg>
  );
}

export function PausePath({ w }: { w: PauseWhatIf }) {
  const { path, pauseAt } = w;
  const W = 560;
  const H = 140;
  const pad = 14;
  const lo = Math.min(0, ...path);
  const hi = Math.max(0, ...path);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i / Math.max(1, path.length - 1)) * (W - pad * 2);
  const y = (v: number) => pad + ((hi - v) / span) * (H - pad * 2);
  const p = pauseAt - 1;
  const pts = (from: number, to: number) =>
    path
      .slice(from, to + 1)
      .map((v, i) => `${x(from + i).toFixed(1)},${y(v).toFixed(1)}`)
      .join(' ');

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Session result path with the first flag marked"
    >
      <line x1={pad} x2={W - pad} y1={y(0)} y2={y(0)} stroke={COLORS.line3} strokeWidth={1} />
      <polyline points={pts(0, p)} fill="none" stroke={COLORS.olive} strokeWidth={3} strokeLinecap="round" />
      <polyline points={pts(p, path.length - 1)} fill="none" stroke={COLORS.danger} strokeWidth={3} strokeLinecap="round" />
      <line
        x1={x(p)}
        x2={x(path.length - 1)}
        y1={y(path[p])}
        y2={y(path[p])}
        stroke={COLORS.olive}
        strokeWidth={2}
        strokeDasharray="5 5"
      />
      <circle cx={x(p)} cy={y(path[p])} r={6} fill={COLORS.olive} stroke={COLORS.bg} strokeWidth={2} />
      <text
        x={x(p)}
        y={y(path[p]) + 22}
        fill="var(--color-olivesoft)"
        fontSize={11}
        fontWeight={700}
        textAnchor="middle"
      >
        first flag
      </text>
    </svg>
  );
}
