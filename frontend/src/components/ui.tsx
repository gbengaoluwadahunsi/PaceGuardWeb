import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { type LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';
import type { BadgeTone } from '@sdk/lib/format';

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
        'font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-faint',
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
        'font-display text-[1.9rem] font-semibold leading-[1.08] tracking-[-0.015em] text-ink text-balance',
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
        'font-display text-2xl font-semibold leading-tight tracking-[-0.01em] text-ink text-balance',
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
    <h3 className={cn('font-display text-lg font-semibold text-ink', className)}>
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
        'rounded-xl border p-5',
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
    neutral: 'border-line2 bg-panel2 text-muted',
    ok: 'border-ok/40 bg-ok/10 text-ok',
    warn: 'border-warn/40 bg-warn/10 text-warn',
    attention: 'border-attention/45 bg-attention/10 text-attention',
    elevated: 'border-danger/50 bg-danger/10 text-danger',
    sim: 'border-dashed border-line3 bg-transparent text-ink2',
    live: 'border-olive/45 bg-olive/10 text-olivesoft',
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
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-[3px] border px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em]',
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
        'inline-flex items-center gap-1.5 rounded-[3px] border border-line bg-panel2 px-2.5 py-1 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink2',
        className
      )}
    >
      {Icon ? <Icon className="h-3.5 w-3.5 text-muted" /> : null}
      {label}
    </span>
  );
}

/* ---------------------------------------------------------------- actions */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'invert';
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
      'bg-action text-onaction hover:bg-actionhover shadow-[var(--shadow-primary)]',
    secondary:
      'border border-line2 bg-panel text-ink shadow-xs hover:border-line3 hover:bg-panel2',
    ghost: 'text-muted hover:bg-panel3/70 hover:text-ink',
    danger:
      'border border-danger/45 bg-danger/10 text-danger hover:bg-danger/20',
    invert: 'bg-bg text-ink hover:bg-bg2',
  };
  const sizes: Record<ButtonSize, string> = {
    sm: 'px-3 py-1.5 text-[12.5px] gap-1.5 rounded-md',
    md: 'px-4 py-2.5 text-[13.5px] gap-2 rounded-lg',
    lg: 'px-5 py-3 text-[15px] gap-2 rounded-lg',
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
    <div className="relative min-w-[140px] flex-1 overflow-hidden rounded-xl border border-line bg-panel p-4">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-olive/70 via-olive/25 to-transparent"
      />
      <Eyebrow>{label}</Eyebrow>
      <div
        className={cn(
          'mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-[-0.01em] tabular-nums',
          tones[tone]
        )}
      >
        {value}
      </div>
      {sub ? <Tiny className="mt-1.5">{sub}</Tiny> : null}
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
      <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-line2 bg-panel2">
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
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line2 bg-panel2',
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
    'flex w-full items-center gap-3 rounded-xl border border-line bg-panel p-3.5 text-left shadow-[var(--shadow-card)] transition duration-150';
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
      <span className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-faint">
        {label}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint ? <Tiny className="mt-1.5">{hint}</Tiny> : null}
    </label>
  );
}

const controlClass =
  'w-full rounded-md border border-line2 bg-panel px-3 py-2.5 text-sm text-ink placeholder:text-faint outline-none transition focus:border-olive/60 focus:ring-2 focus:ring-olive/15';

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
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border font-mono text-[11px] font-semibold',
                active || done
                  ? 'border-olive bg-olive text-onolive'
                  : 'border-line2 bg-panel2 text-muted'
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

