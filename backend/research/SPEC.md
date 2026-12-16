# Spec: Commitment-breach detection benchmark

Status: implemented (v1) · Data: **SIMULATED** unless a file says otherwise

## Research question

Can rules a trader writes for themselves (the seven PaceGuard commitments, evaluated by
the deterministic engine) detect commitment-breach episodes nearly as well as learned
models (a windowed MLP and a Gaussian HMM), while every alert stays auditable?

**H1.** At a matched false-alert rate, rule-based episode recall is within 15 percentage
points of the best learned baseline.
**H2.** Rules miss mostly *low-intensity* episodes; the gap closes as intensity rises.
**H3.** Bayesian online change-point detection (BOCPD) on trade cadence and stake size
recovers episode boundaries without labels.

These are hypotheses, not claims. The pipeline reports whatever the data says.

## Why the benchmark is not circular

Labels come from a **latent behavioural state** in the generator, never from the
engine's thresholds. A trader is either *steady* or *in an episode*. Episodes:

- start with a hazard that rises after losses (`0.003 + 0.03·[loss streak ≥ 2] + 0.02·[session net < −2·stake]`,
  scaled by a per-trader susceptibility in [0.3, 2.0]);
- last 4–12 trades, with an intensity `ι ∈ [0.2, 1.0]`;
- change a random subset of {pace, post-loss stake escalation, session extension}. An
  extension episode keeps the session going until the episode ends.

So a mild episode can stay under every threshold (rules miss it), and steady
behaviour can cross a threshold by noise: a large one-off stake, a quick re-entry, an
ordinary run of losses (false alerts). Both kinds of error are possible for every detector.

Each synthetic trader also writes their own Constitution, set relative to their own
normal behaviour with per-trader looseness (for example `maxStake = baseStake × U(1.6, 2.6)`).

## Data

| Set | Source | Labels | Use |
|---|---|---|---|
| Synthetic | `backend/research/src/latent-sim.ts`, seed `20261218`, 300 traders × 12 sessions | latent episode state | benchmark, ablation, BOCPD evaluation |
| Real (optional) | PaceGuard export of a Deriv **Demo** account | none (or pre-registered by hand) | case study, BOCPD timeline |

Real exports are git-ignored and never leave the machine.

## Detectors

| Detector | Type | Notes |
|---|---|---|
| **PaceGuard rules** | deterministic | real engine (`analyze`), streamed trade by trade; alert = a commitment first crossed in the session |
| Windowed MLP | supervised, sequence | last 8 trades' features, flattened. A small sequence model without a deep-learning dependency |
| Gaussian HMM | unsupervised | 2 states, fitted per trader by EM (numpy), causal forward filter |
| Random | floor | alerts at the rules' rate |

All features are causal: trade *t* sees only trades ≤ *t*. Traders are split 60/20/20
(train/validation/test) **by trader**, so no trader appears in two splits.

## Metrics (test traders only)

- **Episode recall**: episodes with ≥ 1 alert between their first and last trade.
- **Alert precision**: alerts that fall inside an episode.
- **False alerts per 100 steady trades.**
- **Time to detection**: trades, and seconds, from episode onset to the first alert.
- **Recall by intensity tercile** (subtle / moderate / severe).
- 95% bootstrap CIs, resampling traders (1,000 draws).

A learned model's threshold is chosen on **validation** traders to match the rules'
false-alert rate there (the fair comparison), and separately at best validation F1.

Ablation: each commitment alone, and all seven minus one.

BOCPD: change-points vs true boundaries (episode starts and ends) within ±2 trades:
precision and recall.

## What must not change

- `backend/src/sdk/engine/` is imported, never modified. No model enters the risk path.
- `backend/tests/replay.test.ts` is untouched.
- Episodes are called **commitment-breach episodes**. No emotion words.
- Every synthetic trade has `simulated: true`, and every figure is titled SIMULATED.

## Limitations to state

Synthetic behaviour is a model of behaviour, not behaviour. The episode mechanism is our
assumption, and results hold *under it*. The real data is one demo account (n = 1), and
demo money may change how people trade. The HMM is fitted on each trader's full unlabelled
sequence (transductive).
