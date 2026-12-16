import type { Commitments, Rule, RuleType } from '../types';
import { money, round2, ruleLabel } from '../lib/format';

/**
 * The seven limits a trader authors into their Constitution.
 * Everything else the engine checks is an automatic observational pattern.
 */
export const CORE_COMMITMENT_TYPES: RuleType[] = [
  'max_stake',
  'daily_loss_limit',
  'trade_frequency',
  'loss_streak_pause',
  'post_loss_stake_escalation',
  'rapid_re_entry',
  'extended_session',
];

/** Automatic checks that describe behaviour but are not one of the seven commitments. */
export const PATTERN_RULE_TYPES: RuleType[] = [
  'pace_trend',
  'stake_trend',
  'post_win_stake_escalation',
  'steady_after_wins',
];

export function isCoreCommitment(type: RuleType): boolean {
  return CORE_COMMITMENT_TYPES.includes(type);
}

export const DEFAULT_COMMITMENTS: Commitments = {
  maxStake: 2,
  dailyLossLimit: 8,
  maxTradesPerHour: 10,
  lossStreak: 3,
  stakeRatio: 1.5,
  minReentrySeconds: 60,
  maxSessionMinutes: 45,
};

export function buildRules(c: Partial<Commitments> = {}): Rule[] {
  return [
    {
      id: 'r-max-stake',
      type: 'max_stake',
      enabled: true,
      config: { maxStake: Number(c.maxStake ?? DEFAULT_COMMITMENTS.maxStake) },
    },
    {
      id: 'r-daily-loss',
      type: 'daily_loss_limit',
      enabled: true,
      config: {
        dailyLossLimit: Number(
          c.dailyLossLimit ?? DEFAULT_COMMITMENTS.dailyLossLimit
        ),
      },
    },
    {
      id: 'r-frequency',
      type: 'trade_frequency',
      enabled: true,
      config: {
        maxTradesPerHour: Number(
          c.maxTradesPerHour ?? DEFAULT_COMMITMENTS.maxTradesPerHour
        ),
      },
    },
    {
      id: 'r-loss-streak',
      type: 'loss_streak_pause',
      enabled: true,
      config: {
        lossStreak: Number(c.lossStreak ?? DEFAULT_COMMITMENTS.lossStreak),
      },
    },
    {
      id: 'r-post-loss-stake',
      type: 'post_loss_stake_escalation',
      enabled: true,
      config: {
        stakeRatio: Number(c.stakeRatio ?? DEFAULT_COMMITMENTS.stakeRatio),
      },
    },
    {
      id: 'r-rapid-reentry',
      type: 'rapid_re_entry',
      enabled: true,
      config: {
        minReentrySeconds: Number(
          c.minReentrySeconds ?? DEFAULT_COMMITMENTS.minReentrySeconds
        ),
      },
    },
    {
      id: 'r-session',
      type: 'extended_session',
      enabled: true,
      config: {
        maxSessionMinutes: Number(
          c.maxSessionMinutes ?? DEFAULT_COMMITMENTS.maxSessionMinutes
        ),
      },
    },
    {
      id: 'r-pace-trend',
      type: 'pace_trend',
      enabled: true,
      config: {},
    },
    {
      id: 'r-stake-trend',
      type: 'stake_trend',
      enabled: true,
      config: {},
    },
    {
      id: 'r-post-win-stake',
      type: 'post_win_stake_escalation',
      enabled: true,
      config: {
        stakeRatio: Number(c.stakeRatio ?? DEFAULT_COMMITMENTS.stakeRatio),
      },
    },
    {
      id: 'r-steady-after-wins',
      type: 'steady_after_wins',
      enabled: true,
      config: {},
    },
  ];
}

export function ruleMeta(
  rule: Rule,
  currency = 'USD',
  stakeUnit?: string
): { label: string; value: string; note: string } {
  const c = rule.config;
  switch (rule.type) {
    case 'max_stake':
      if (stakeUnit === 'lots') {
        return {
          label: 'Maximum volume',
          value: `${round2(c.maxStake ?? 0)} lots`,
          note: 'per trade (MT5 volume)',
        };
      }
      return {
        label: ruleLabel(rule.type),
        value: money(c.maxStake ?? 0, currency),
        note: 'per trade',
      };
    case 'daily_loss_limit':
      return {
        label: ruleLabel(rule.type),
        value: money(c.dailyLossLimit ?? 0, currency),
        note: 'net result floor',
      };
    case 'trade_frequency':
      return {
        label: ruleLabel(rule.type),
        value: `${c.maxTradesPerHour ?? 0} / hour`,
        note: 'rolling 60-minute window',
      };
    case 'loss_streak_pause':
      return {
        label: ruleLabel(rule.type),
        value: `${c.lossStreak ?? 0} losses`,
        note: 'pause threshold',
      };
    case 'post_loss_stake_escalation':
      return {
        label: ruleLabel(rule.type),
        value: `${c.stakeRatio ?? 0}× baseline`,
        note: 'after a loss',
      };
    case 'rapid_re_entry':
      return {
        label: ruleLabel(rule.type),
        value: `${c.minReentrySeconds ?? 0}s`,
        note: 'after a loss',
      };
    case 'extended_session':
      return {
        label: ruleLabel(rule.type),
        value: `${c.maxSessionMinutes ?? 0} min`,
        note: 'planned maximum',
      };
    case 'pace_trend':
      return {
        label: ruleLabel(rule.type),
        value: 'vs baseline',
        note: 'observational pace trend',
      };
    case 'stake_trend':
      return {
        label: ruleLabel(rule.type),
        value: 'vs baseline',
        note: 'observational stake trend',
      };
    case 'post_win_stake_escalation':
      return {
        label: ruleLabel(rule.type),
        value: `${c.stakeRatio ?? 0}× baseline`,
        note: 'after a win',
      };
    case 'steady_after_wins':
      return {
        label: ruleLabel(rule.type),
        value: 'Reinforcement',
        note: 'consistency after wins',
      };
    default:
      return { label: ruleLabel(rule.type), value: '—', note: '' };
  }
}

export const TIMEZONES = [
  'UTC',
  'Africa/Lagos',
  'Europe/London',
  'Asia/Kuala_Lumpur',
  'Asia/Singapore',
  'Asia/Dubai',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
];

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'MYR', 'NGN'];
