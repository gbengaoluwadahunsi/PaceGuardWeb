# PaceGuard Behavioural Model

## Principles

- **Deterministic**: same ordered inputs + same engine version => same output.
- **Evidence before interpretation**: every triggered rule emits evidence.
- **User agency**: insights are prompts; no trade blocking/placement/recommendation.
- **No clinical claims**: no emotion inference, diagnosis, or outcome prediction.

## Engine versions

- `ENGINE_VERSION = pg-engine-1.0.0`
- `FEATURE_VERSION = feat-1.0.0`
- `RULE_VERSION = rule-1.0.0`
- `DEFAULT_MIN_SAMPLE = 20`

## Features

Computed from eligible trades (sorted by openedAt, valid outcome):

- `eligibleCount`, `totalCount`
- `tradesLastHour`
- `sessionDurationMinutes`
- `intervalMedianSeconds`, `intervalP25Seconds`, `intervalP75Seconds`
- `stakeMedian`, `stakeMad`, `stakeMax`, `stakeVariability`
- `netProfit`
- `dailyNetProfit`, `dailyEligibleCount` (calendar day in the profile timezone)
- `lossStreak`, `maxLossStreak`
- `winStreak`, `maxWinStreak`, `winCount`, `lossCount`, `winRate`
- `avgWin`, `avgLoss`, `profitFactor`
- `postLoss` (loss stake, next stake, re-entry seconds, stake ratio)
- `postWin` (win stake, next stake, re-entry seconds, stake ratio)

## Baseline

- Uses prior trades (excluding latest session) when enough sample exists.
- Requires `minSample` (default 20) for "ready" baseline.
- Quality: `poor | acceptable | good` based on sample count.
- Stores median/MAD stake, median/MAD interval, frequency/hour, window.
- Stores baseline `winRate`, `avgWin`, `avgLoss` and `profitFactor` for trend context.

## Rules

| Rule | Trigger |
|---|---|
| `max_stake` | stake (or MT5 volume, in lots) > maxStake |
| `daily_loss_limit` | net result on the current calendar day (profile timezone) <= -dailyLossLimit |
| `trade_frequency` | tradesLastHour > maxTradesPerHour |
| `loss_streak_pause` | longest loss streak this session >= lossStreak |
| `post_loss_stake_escalation` | post-loss stake ratio >= stakeRatio |
| `rapid_re_entry` | post-loss re-entry < minReentrySeconds |
| `extended_session` | sessionDurationMinutes >= maxSessionMinutes |
| `pace_trend` | current pace >= 1.5× or <= 0.67× baseline pace |
| `stake_trend` | current median stake >= 1.3× or <= 0.7× baseline median |
| `post_win_stake_escalation` | post-win stake ratio >= stakeRatio |
| `steady_after_wins` | ≥3 wins, post-win stake ratio <= 1.15×, low stake variability |

The first seven rules are the **seven commitments** a trader authors. `pace_trend`, `stake_trend`, `post_win_stake_escalation` and `steady_after_wins` are **four automatic checks** (`kind: trend` or `positive`). They never count as breaches or change `behaviouralState`; only the seven commitments do.

## Output

- `baseline`, `features`, `evaluations[]`, `events[]`, `summary`.
- Each evaluation has status, severity, confidence, data quality, evidence, related trade IDs and `kind` (`risk | trend | positive`).
- `summary` exposes `breachCount`, `trendCount`, `positiveCount` and keeps `triggeredCount` as the total number of triggered insights.
- `summary.behaviouralState`: `stable | watch | elevated` (risk breaches only).

## Demo scenarios

Seed `20261218`:
- **Calm** — 24 baseline + 14 current trades, 0 breaches; may surface a positive or trend insight.
- **Escalation** — 26 baseline + 21 current trades, triggers the 7 risk commitments plus any matching trend/win patterns.

## Responsible framing

- Do not describe win streaks as “hot” or encourage more trading.
- Positive patterns reinforce **consistency**, not winning.
- Trends are descriptive comparisons with the user’s own baseline, never predictions.
- Every pattern shows evidence and can be ignored or dismissed.