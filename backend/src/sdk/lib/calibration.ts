import type { RuleType } from '../types';

/**
 * Per-rule calibration from the SIMULATED research benchmark.
 * Source: research/results/results.json (seed 20261218, 60 held-out synthetic traders).
 * These numbers describe simulated breach-episode detection, not any real account.
 */
export const CALIBRATION_SOURCE =
  'SIMULATED benchmark: 300 synthetic traders, 60 held-out test traders (seed 20261218)';

export interface RuleCalibration {
  ruleId: RuleType;
  /** Share of this rule's out-of-episode alerts that were inside a simulated episode. */
  alertPrecision: number;
  /** Alerts per 100 steady trades when this rule ran alone. */
  falseAlertsPer100Steady: number;
  note: string;
}

const CALIBRATION: Partial<Record<RuleType, RuleCalibration>> = {
  max_stake: {
    ruleId: 'max_stake',
    alertPrecision: 0.4,
    falseAlertsPer100Steady: 1.39,
    note: 'Exact stake-limit crossing; alone it flags a simulated episode with about 40% precision.',
  },
  daily_loss_limit: {
    ruleId: 'daily_loss_limit',
    alertPrecision: 0.31,
    falseAlertsPer100Steady: 1.0,
    note: 'Compares the day net against an exact floor; outcomes vary, so some crossings occur outside simulated episodes.',
  },
  trade_frequency: {
    ruleId: 'trade_frequency',
    alertPrecision: 0.8,
    falseAlertsPer100Steady: 0.01,
    note: 'High precision when it fires, but it fires rarely in the simulated benchmark.',
  },
  loss_streak_pause: {
    ruleId: 'loss_streak_pause',
    alertPrecision: 0.103,
    falseAlertsPer100Steady: 2.82,
    note: 'Outcome-based: losing runs happen by chance. Alone its precision (10.3%) is below the 13.4% episode base rate, and 16.5% of its out-of-episode alerts came within 5 trades before an episode (random: 9.8%). Treat it as a pause prompt and weak early warning, not a strong breach detector.',
  },
  post_loss_stake_escalation: {
    ruleId: 'post_loss_stake_escalation',
    alertPrecision: 0.408,
    falseAlertsPer100Steady: 1.28,
    note: 'Compares the next stake after a loss with your own baseline median stake.',
  },
  rapid_re_entry: {
    ruleId: 'rapid_re_entry',
    alertPrecision: 0.348,
    falseAlertsPer100Steady: 1.7,
    note: 'Carries the most simulated detection: removing it costs about 15 points of episode recall.',
  },
  extended_session: {
    ruleId: 'extended_session',
    alertPrecision: 0.161,
    falseAlertsPer100Steady: 0.63,
    note: 'Tracks session length; fires rarely in the simulated benchmark.',
  },
};

export function calibrationFor(ruleId: RuleType): RuleCalibration | null {
  return CALIBRATION[ruleId] ?? null;
}
