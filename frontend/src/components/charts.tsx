import type { PauseWhatIf } from '@sdk/replay';

const COLORS = {
  olive: 'var(--color-olive)',
  line3: 'var(--color-line3)',
  danger: 'var(--color-danger)',
  bg: 'var(--color-bg)',
};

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
