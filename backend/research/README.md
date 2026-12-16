# PaceGuard research: commitment-breach detection benchmark

Can rules a trader writes for themselves detect commitment-breach episodes nearly as well
as learned models, while every alert stays auditable? Method, hypotheses and limitations:
[SPEC.md](SPEC.md). Full generated tables: [results/RESULTS.md](results/RESULTS.md).

**All benchmark data is SIMULATED.** Labels come from a latent behavioural state in the
generator, not from PaceGuard's thresholds. Nothing here runs in the app, and no model
enters the risk path. `backend/src/sdk/engine/` is imported unchanged.

## Findings (seed 20261218, 300 synthetic traders, 60 held out for test)

| Detector | Episode recall | Alert precision | False alerts / 100 steady trades |
|---|---|---|---|
| PaceGuard rules (as shipped) | 86.1% | 26.1% | 7.93 |
| PaceGuard rules, re-armed alerts (variant) | 93.1% | 29.6% | 9.57 |
| Windowed MLP | 89.2% | 37.1% | 3.37 |
| Gaussian HMM (unsupervised) | 76.4% | 21.4% | 5.85 |
| Random alerts at the rules' rate | 52.4% | 13.6% | 9.20 |

1. **Recall is close; precision is not.** The rules reach 97% of the windowed MLP's
   recall (86.1 vs 89.2, H1 supported: within 15 points). But they raise about 2.4 times
   as many false alerts (7.93 vs 3.37 per 100 steady trades). The gap is in precision, not
   detection.
2. **Most misses are an alerting decision, not a detection failure.** Of 40 missed test
   episodes, 35 happened while a commitment was already breached earlier in the session when
   alerts fire once per commitment per session. The app now adopts re-arming: it alerts
   again whenever a commitment goes from clear to breached. That lifts recall to 93.1%,
   above the learned models, for 1.6 more false alerts per 100 steady trades. The real-Demo
   validation report (`npm run research:real`) runs the same engine on Demo exports, shows
   observable rule crossings, and states its Demo-only limits.
3. **H2 is not supported.** The rules trail the MLP at every intensity (subtle 81 vs 85,
   moderate 87.5 vs 89.8, severe 90 vs 93). The gap does not close as episodes get more
   severe.
4. **One commitment carries the detection.** Removing rapid re-entry costs 14.9 points of
   recall; removing trade frequency costs 0.3 (with these thresholds it almost never fires).
   Loss-streak pause has precision (10.3%) below the base rate (13.4%), because it watches
   outcomes, not behaviour. 16.5% of its out-of-episode alerts come just before an episode
   starts (chance: 9.8%), so it acts as a weak early warning.
5. **Change-points are recoverable without labels (H3 supported).** BOCPD on re-entry gap
   and stake finds 73.8% of true episode boundaries at 49.3% precision, within 2 trades
   (random placement: 23.4% / 15.6%), with a median delay of 2 trades.

The learned models needed 180 traders of labelled episodes to get there. Real traders have
no such labels, and the rules need none.

## Limitations

- Synthetic behaviour is a model of behaviour. Results hold under the episode mechanism in
  `src/latent-sim.ts`, which is our assumption.
- Learned models are tested on data from the same generator they were trained on
  (in-distribution), which favours them.
- Each synthetic trader's commitments are drawn relative to their own normal behaviour. Real
  traders may set looser or tighter limits.
- The HMM and BOCPD standardise over each trader's full unlabelled sequence (transductive).
- The real-data case study is one Demo account (n = 1). Demo money may change behaviour.

## Reproduce

Needs Node (repo root `npm install`) and Python 3.11+ with `pip install -r backend/research/requirements.txt`.

```bash
npm run research:data     # SIMULATED cohort -> backend/research/data/synthetic/ (~6 min, parallel)
npm run research:bench    # benchmark, ablation, figures -> backend/research/results/ (~4 min)
npm run research:bocpd    # change-point detection + timeline figure (~1 min)
```

Real Demo data (optional, stays on your machine): in the running app open the browser
console, run `copy(localStorage.getItem('paceguard:v1'))`, paste into
`backend/research/data/real/paceguard-state.json`, then:

```bash
npm run research:real     # streams Demo trades through the engine -> report.json + report.md
npm run research:bocpd    # also draws results/fig_real_timeline.png
```

`backend/research/data/` is git-ignored. Below about 150 trades the real timeline renders, but
report no statistics from it.

## Files

| Path | What |
|---|---|
| `src/latent-sim.ts` | latent-state trader generator (episodes, intensity, per-trader Constitution) |
| `src/engine-stream.ts` | streams trades through the real engine, as the app's replay does |
| `src/build-dataset.ts` | builds the cohort in parallel shards |
| `src/run-real.ts` | Demo export(s) -> trades CSV + `report.json`/`report.md` validation report |
| `src/realReport.ts` | pure Demo-data validation report (re-armed crossings, limits, multi-account merge) |
| `py/common.py` | causal features, alert and episode metrics, bootstrap CIs |
| `py/models.py` | windowed MLP and numpy Gaussian HMM |
| `py/benchmark.py` | the benchmark, ablation, figures, `RESULTS.md` |
| `py/bocpd.py` | Bayesian online change-point detection and evaluation |
| `backend/tests/research-sim.test.ts` (repo root) | determinism and labelling checks |
