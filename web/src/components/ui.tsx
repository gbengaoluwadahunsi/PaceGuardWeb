import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/cn';
import type { BadgeTone } from '../core/lib/format';

/* ---------------------------------------------------------------- layout */

export function Row({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {children}
    </div>
  );
}

export function RowBetween({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------- text */

export function Eyebrow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'text-[11px] font-semibold uppercase tracking-[0.14em] text-muted',
        className
      )}
    >
      {children}
    </div>
  );
}

export function H1({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h1
      className={cn(
        'font-display text-[1.9rem] font-extrabold leading-[1.12] tracking-[-0.03em] text-ink',
        className
      )}
    >
      {children}
    </h1>
  );
}

export function H2({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        'font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-ink',
        className
      )}
    >
      {children}
    </h2>
  );
}

export function H3({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h3 className={cn('font-display text-lg font-bold text-ink', className)}>
      {children}
    </h3>
  );
}

export function Body({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={cn('text-sm leading-relaxed text-ink2', className)}>
      {children}
    </p>
  );
}

export function Small({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <p className={cn('text-[13px] leading-5 text-muted', className)}>{children}</p>;
}

export function Tiny({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <p className={cn('text-[11.5px] leading-4 text-faint', className)}>{children}</p>;
}

export function Mono({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={cn('font-mono text-xs text-ink2', className)}>{children}</span>;
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('my-4 h-px w-full bg-line', className)} />;
}

/* ---------------------------------------------------------------- surfaces */

export function Card({
  children,
  hero = false,
  flat = false,
  className,
  onClick,
  id,
}: {
  children: ReactNode;
  hero?: boolean;
  flat?: boolean;
  className?: string;
  onClick?: () => void;
  id?: string;
}) {
  return (
    <div
      id={id}
      onClick={onClick}
      className={cn(
        'rounded-2xl border p-5',
        hero
          ? 'border-line2 bg-panel shadow-[var(--shadow-hero)]'
          : flat
            ? 'border-line bg-panel2/75'
            : 'border-line bg-panel shadow-[var(--shadow-card)]',
        onClick &&
          'cursor-pointer transition duration-150 hover:-translate-y-[1px] hover:border-line2',
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  label,
  tone = 'neutral',
  dot = false,
  className,
}: {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: 'border-line2 bg-panel3 text-muted',
    ok: 'border-ok/35 bg-ok/10 text-ok',
    warn: 'border-warn/35 bg-warn/10 text-warn',
    attention: 'border-attention/40 bg-attention/10 text-attention',
    elevated: 'border-danger/45 bg-danger/10 text-danger',
    sim: 'border-line2 bg-panel3 text-ink2',
    live: 'border-olive/40 bg-olive/10 text-olivesoft',
  };
  const dots: Record<BadgeTone, string> = {
    neutral: 'bg-muted',
    ok: 'bg-ok',
    warn: 'bg-warn',
    attention: 'bg-attention',
    elevated: 'bg-danger',
    sim: 'bg-faint',
    live: 'bg-olive',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        tones[tone],
        className
      )}
    >
      {dot ? <span className={cn('h-1.5 w-1.5 rounded-full', dots[tone])} /> : null}
      {label}
    </span>
  );
}

export function Chip({
  label,
  icon: Icon,
  className,
}: {
  label: string;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-line2 bg-panel3 px-3 py-1 text-[11.5px] font-semibold text-ink2',
        className
      )}
    >
      {Icon ? <Icon className="h-3.5 w-3.5 text-muted" /> : null}
      {label}
    </span>
  );
}

/* ---------------------------------------------------------------- actions */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      'bg-olive text-onolive hover:bg-olivehover shadow-[var(--shadow-primary)]',
    secondary:
      'border border-line2 bg-panel text-ink shadow-xs hover:border-line3 hover:bg-panel2',
    ghost: 'text-muted hover:bg-panel3/70 hover:text-ink',
    danger:
      'border border-danger/45 bg-danger/10 text-danger hover:bg-danger/20',
  };
  const sizes: Record<ButtonSize, string> = {
    sm: 'px-3 py-1.5 text-[12.5px] gap-1.5 rounded-lg',
    md: 'px-4 py-2.5 text-[13.5px] gap-2 rounded-xl',
    lg: 'px-5 py-3 text-[15px] gap-2 rounded-xl',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-semibold tracking-[-0.01em] transition duration-150 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {Icon ? <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'} /> : null}
      {children}
    </button>
  );
}

export function BackButton({ label = 'Back' }: { label?: string }) {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(-1)}
      className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted transition hover:text-ink"
    >
      <ArrowLeft className="h-4 w-4" />
      {label}
    </button>
  );
}

/* ---------------------------------------------------------------- page bits */

export function PageHeader({
  title,
  subtitle,
  right,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-5">
      {eyebrow ? <Eyebrow className="mb-1.5">{eyebrow}</Eyebrow> : null}
      <RowBetween>
        <div>
          <H2>{title}</H2>
          {subtitle ? <Small className="mt-1">{subtitle}</Small> : null}
        </div>
        {right}
      </RowBetween>
    </div>
  );
}

export function SectionHead({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <RowBetween className="mb-3">
      <H3>{title}</H3>
      {action}
    </RowBetween>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'ok' | 'attention' | 'elevated';
}) {
  const tones = {
    default: 'text-ink',
    ok: 'text-ok',
    attention: 'text-attention',
    elevated: 'text-danger',
  } as const;
  return (
    <div className="min-w-[140px] flex-1 rounded-2xl border border-line bg-panel p-4 shadow-[var(--shadow-card)]">
      <Eyebrow>{label}</Eyebrow>
      <div
        className={cn(
          'mt-1.5 font-display text-[1.6rem] font-extrabold tracking-[-0.03em] tabular-nums',
          tones[tone]
        )}
      >
        {value}
      </div>
      {sub ? <Tiny className="mt-1">{sub}</Tiny> : null}
    </div>
  );
}

export function MetricLine({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <span className="text-[12.5px] text-muted">{k}</span>
      <span className="text-right text-[13px] font-semibold tabular-nums text-ink">{v}</span>
    </div>
  );
}

export function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-[130px] flex-1 rounded-xl border border-line bg-panel2/80 p-3">
      <Eyebrow>{k}</Eyebrow>
      <div className="mt-1 text-[13px] font-semibold tabular-nums text-ink">{v}</div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line2 bg-panel3">
        <Icon className="h-6 w-6 text-olive" />
      </div>
      <H3 className="mt-4">{title}</H3>
      <Small className="mt-1.5 max-w-md">{text}</Small>
      {action ? <div className="mt-4">{action}</div> : null}
    </Card>
  );
}

export function ListRow({
  icon: Icon,
  title,
  subtitle,
  right,
  onClick,
  danger = false,
}: {
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
}) {
  const content = (
    <>
      {Icon ? (
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line2 bg-panel3',
            danger && 'text-danger'
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-semibold text-ink">{title}</div>
        {subtitle ? <div className="mt-0.5 text-xs text-muted">{subtitle}</div> : null}
      </div>
      {right}
    </>
  );

  const className =
    'flex w-full items-center gap-3 rounded-2xl border border-line bg-panel p-3.5 text-left shadow-[var(--shadow-card)] transition duration-150';
  if (onClick) {
    return (
      <button
        onClick={onClick}
        className={cn(className, 'hover:-translate-y-[1px] hover:border-line2')}
      >
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}

/* ---------------------------------------------------------------- forms */

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
        {label}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint ? <Tiny className="mt-1.5">{hint}</Tiny> : null}
    </label>
  );
}

const controlClass =
  'w-full rounded-xl border border-line2 bg-bg px-3 py-2.5 text-sm text-ink placeholder:text-faint outline-none transition focus:border-olive/50 focus:ring-2 focus:ring-olive/20';

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(controlClass, props.className)} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea {...props} className={cn(controlClass, 'min-h-24 resize-y', props.className)} />
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn(controlClass, 'appearance-none', props.className)} />
  );
}

export function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className="flex w-full items-center justify-between gap-4 text-left"
    >
      <span className="text-[13px] leading-5 text-ink2">{label}</span>
      <span
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full border transition',
          value ? 'border-olive bg-olive' : 'border-line2 bg-panel3'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-4.5 w-4.5 rounded-full transition-all',
            value ? 'left-[22px] bg-onolive' : 'left-0.5 bg-muted'
          )}
          style={{ height: 18, width: 18 }}
        />
      </span>
    </button>
  );
}

/* ---------------------------------------------------------------- progress */

export function Meter({ pct }: { pct: number }) {
  return (
    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-panel3">
      <div
        className="h-full rounded-full bg-olive transition-all"
        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
      />
    </div>
  );
}

export function ProgressRing({
  progress,
  size = 96,
  stroke = 8,
  children,
}: {
  progress: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-panel3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-olive)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function Stepper({
  step,
  labels,
}: {
  step: number;
  labels: string[];
}) {
  return (
    <div className="mb-5 flex items-center gap-2">
      {labels.map((label, i) => {
        const n = i + 1;
        const active = n === step;
        const done = n < step;
        return (
          <div key={label} className="flex flex-1 items-center gap-2">
            <div
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold',
                active || done
                  ? 'border-olive bg-olive text-onolive'
                  : 'border-line2 bg-panel3 text-muted'
              )}
            >
              {n}
            </div>
            <span
              className={cn(
                'hidden text-[12px] font-semibold sm:block',
                active ? 'text-ink' : 'text-muted'
              )}
            >
              {label}
            </span>
            {i < labels.length - 1 ? (
              <div className={cn('h-px flex-1', done ? 'bg-olive/50' : 'bg-line2')} />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  full = false,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
  full?: boolean;
}) {
  return (
    <div
      className={cn(
        'inline-flex rounded-xl border border-line bg-panel3/80 p-1',
        full && 'flex w-full'
      )}
    >
      {options.map((opt) => {
        const on = opt.value === value;
        return (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            className={cn(
              'rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition duration-150',
              full && 'flex-1',
              on
                ? 'bg-panel text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                : 'text-muted hover:text-ink'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
