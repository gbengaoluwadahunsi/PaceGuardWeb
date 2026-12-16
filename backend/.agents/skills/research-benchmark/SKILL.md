---
name: research-benchmark
description: Work on PaceGuard's offline ML benchmark in backend/research/: the latent-state trader simulator, the rules-vs-learned-models comparison, ablation, BOCPD change-point detection and the real Demo-account case study. Use when editing backend/research/src/*.ts, backend/research/py/*.py, backend/research/SPEC.md or backend/research/README.md, rerunning the benchmark, adding a baseline or metric, or updating the published findings.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Research benchmark

Offline evaluation of PaceGuard's seven commitments against learned baselines. **All
benchmark data is SIMULATED.** Nothing here runs in the app, and no model enters the risk
path. The engine is imported, never modified.

## Files

- `backend/research/SPEC.md` — question, hypotheses, method, limitations. Read first.
- `backend/research/src/latent-sim.ts` — latent-state generator (episodes, intensity, per-trader Constitution).
- `backend/research/src/engine-stream.ts` — streams trades through the real engine, as the replay does.
- `backend/research/src/build-dataset.ts` — builds the cohort in parallel shards (the engine costs ~9 ms a call).
- `backend/research/src/run-real.ts` — a Deriv Demo export -> the same CSV shape, without labels.
- `backend/research/py/common.py` — causal features, alert and episode metrics, bootstrap CIs.
- `backend/research/py/models.py` - windowed MLP and numpy Gaussian HMM.
- `backend/research/py/benchmark.py` — benchmark, ablation, re-armed variant, figures, `results/RESULTS.md`.
- `backend/research/py/bocpd.py` — Bayesian online change-point detection.
- `backend/tests/research-sim.test.ts` — determinism and labelling checks.

## Invariants

1. **Labels never come from engine thresholds.** Episodes are a latent state in the
   generator. If a change makes labels depend on `cross_*` or `active_*`, the benchmark
   becomes circular. Stop and say so.
2. **Features are causal.** Trade *t* sees only trades <= *t*.
3. **Split by trader** (60/20/20). Thresholds are chosen on validation, never on test.
4. **Every figure title and table says SIMULATED.** Real-data outputs say REAL and n = 1.
5. **Report what the run says.** Never tune the comparison so the rules win. A failed
   hypothesis is reported as failed (H2 currently is).
6. Real exports (`backend/research/data/real/`) are git-ignored and stay on the machine. Only Demo
   (virtual) trades are accepted.

## Run

```bash
npm run research:data    # ~6 min, 300 traders
npm run research:bench   # ~4 min
npm run research:bocpd   # ~1 min
npm run research:real    # optional, needs backend/research/data/real/paceguard-state.json
```

Python: `pip install -r backend/research/requirements.txt`. After a rerun, update the findings in
`backend/research/README.md` from `results/RESULTS.md` and `results/bocpd.json`. Never type
numbers by hand.

## Gotchas

- Changing the generator changes every number. Bump nothing in the engine, but re-run all
  three steps and re-check the README numbers.
- Below ~150 real trades, the real timeline renders but supports no statistics.
- `rising_edge` alerting makes very low thresholds noisy. The trade-off plot is clipped at
  11 false alerts per 100 steady trades for that reason.
