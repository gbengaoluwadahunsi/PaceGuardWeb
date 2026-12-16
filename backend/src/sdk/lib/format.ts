import type {
  Confidence,
  DataQuality,
  InterventionLevel,
  RuleKind,
  RuleType,
  Severity,
} from '../types';

const CUR: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  MYR: 'RM',
  NGN: '₦',
  JPY: '¥',
};

export type BadgeTone =
  | 'neutral'
  | 'ok'
  | 'warn'
  | 'attention'
  | 'elevated'
  | 'sim'
  | 'live';

export function money(
  n: number | null | undefined,
  currency = 'USD'
): string {
  const sym = CUR[currency] ?? '';
  const v = Math.abs(Number(n) || 0).toFixed(2);
  return (Number(n) < 0 ? '−' : '') + sym + v;
}

export function round2(x: number): number {
  return Math.round((Number(x) + Number.EPSILON) * 100) / 100;
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!isFinite(diff)) return '—';
  if (diff < 45) return 'just now';
  if (diff < 3600) return Math.round(diff / 60) + 'm ago';
  if (diff < 86400) return Math.round(diff / 3600) + 'h ago';
  return Math.round(diff / 86400) + 'd ago';
}

export function fmtDur(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  const hours = Math.floor(mins / 60);
  if (hours > 0) {
    const rem = mins % 60;
    return rem ? `${hours}h ${rem}m` : `${hours}h`;
  }
  return `${mins}m`;
}

export function mmss(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

export const RULE_LABEL: Record<RuleType, string> = {
  max_stake: 'Maximum stake',
  daily_loss_limit: 'Daily loss limit',
  trade_frequency: 'Trade frequency',
  loss_streak_pause: 'Loss-streak pause',
  post_loss_stake_escalation: 'Post-loss stake escalation',
  rapid_re_entry: 'Rapid re-entry',
  extended_session: 'Session duration',
  pace_trend: 'Pace trend',
  stake_trend: 'Stake trend',
  post_win_stake_escalation: 'Stake after a win',
  steady_after_wins: 'Steady after wins',
};

export function ruleLabel(id: RuleType | string): string {
  return RULE_LABEL[id as RuleType] || String(id);
}

export function sevLabel(s: Severity): string {
  return (
    { info: 'Info', attention: 'Attention', elevated: 'Elevated', critical: 'Critical' }[
      s
    ] || 'Info'
  );
}

export function insightLabel(e: {
  kind?: RuleKind;
  severity: Severity;
}): string {
  if (e.kind === 'positive') return 'Positive';
  if (e.kind === 'trend') return 'Trend';
  return sevLabel(e.severity);
}

export function insightTone(e: {
  kind?: RuleKind;
  severity: Severity;
}): BadgeTone {
  if (e.kind === 'positive') return 'ok';
  if (e.kind === 'trend') {
    return e.severity === 'attention' ? 'attention' : 'neutral';
  }
  return sevTone(e.severity);
}

export function sevTone(s: Severity): BadgeTone {
  const map: Record<Severity, BadgeTone> = {
    info: 'neutral',
    attention: 'attention',
    elevated: 'elevated',
    critical: 'elevated',
  };
  return map[s] ?? 'neutral';
}

export function confidenceLabel(c: Confidence): string {
  return (
    { low: 'Low', moderate: 'Moderate', high: 'High', not_assessed: 'Not assessed' }[
      c
    ] || 'Not assessed'
  );
}

export function qualityLabel(q: DataQuality): string {
  return { poor: 'Limited', acceptable: 'Acceptable', good: 'Good' }[q] || 'Limited';
}

export function levelLabel(l: InterventionLevel | null | undefined): string {
  return (
    {
      awareness: 'Awareness',
      reflection: 'Reflection',
      regulation: 'Regulation',
      reinforcement: 'Reinforcement',
    }[l as InterventionLevel] || 'Awareness'
  );
}

export function riskLabel(v: number): { label: string; desc: string } {
  if (v <= 1.5) {
    return {
      label: 'Low risk',
      desc: 'Your commitments favour a measured pace with limited exposure per trade.',
    };
  }
  if (v <= 3) {
    return {
      label: 'Moderate risk',
      desc: 'You accept a moderate impact from external factors within the limits you set.',
    };
  }
  return {
    label: 'High risk',
    desc: 'You accept a higher impact per trade. Your pause and loss limits matter more.',
  };
}

export function uid(prefix?: string): string {
  const g = globalThis as unknown as {
    crypto?: { randomUUID?: () => string };
  };
  let id: string;
  if (g.crypto && typeof g.crypto.randomUUID === 'function') {
    id = g.crypto.randomUUID();
  } else {
    id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
  return prefix ? prefix + '-' + id : id;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function defaultTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
