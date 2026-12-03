export type Commitments = {
  maxStake: number;
  dailyLossLimit: number;
  maxTradesPerHour: number;
  lossStreak: number;
  stakeRatio: number;
  minReentrySeconds: number;
  maxSessionMinutes: number;
};

export type RuleRow = {
  rule_type: string;
  config: Record<string, number>;
  enabled: boolean;
};

export const DEFAULT_COMMITMENTS: Commitments = {
  maxStake: 2,
  dailyLossLimit: 8,
  maxTradesPerHour: 10,
  lossStreak: 3,
  stakeRatio: 1.5,
  minReentrySeconds: 60,
  maxSessionMinutes: 45,
};

export function buildRules(commitments: Commitments): RuleRow[] {
  return [
    {
      rule_type: 'max_stake',
      config: { maxStake: commitments.maxStake },
      enabled: true,
    },
    {
      rule_type: 'daily_loss_limit',
      config: { dailyLossLimit: commitments.dailyLossLimit },
      enabled: true,
    },
    {
      rule_type: 'trade_frequency',
      config: { maxTradesPerHour: commitments.maxTradesPerHour },
      enabled: true,
    },
    {
      rule_type: 'loss_streak_pause',
      config: { lossStreak: commitments.lossStreak },
      enabled: true,
    },
    {
      rule_type: 'post_loss_stake_escalation',
      config: { stakeRatio: commitments.stakeRatio },
      enabled: true,
    },
    {
      rule_type: 'rapid_re_entry',
      config: { minReentrySeconds: commitments.minReentrySeconds },
      enabled: true,
    },
    {
      rule_type: 'extended_session',
      config: { maxSessionMinutes: commitments.maxSessionMinutes },
      enabled: true,
    },
    {
      rule_type: 'pace_trend',
      config: {},
      enabled: true,
    },
    {
      rule_type: 'stake_trend',
      config: {},
      enabled: true,
    },
    {
      rule_type: 'post_win_stake_escalation',
      config: { stakeRatio: commitments.stakeRatio },
      enabled: true,
    },
    {
      rule_type: 'steady_after_wins',
      config: {},
      enabled: true,
    },
  ];
}
