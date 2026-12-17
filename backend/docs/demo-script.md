# PaceGuard demo script — Build Smarter Fintech with AI

**Event:** Friday 18 December 2026, Deriv HQ, Cyberjaya (Codex Malaysia Community)
**Slot:** 5 minutes, 7 slides plus a 40-second live demo, synthetic data only
**Speaker:** Gbenga Oluwadahunsi, PhD, Applied ML / AI Engineer
**One line:** PaceGuard checks trades against written risk limits, trade by trade, and shows the evidence: a mirror for the trader, an audit trail for the broker. It never places, blocks or recommends a trade.

> **Angle for this room.** Talk as an applied ML engineer, not as a developer walking through features. The story has three parts: what I shipped with Codex, how I tested whether it needed a model, and what that test found. The headline is that **I built the eval before the model, and the eval found a product bug instead.** The Codex build story stays (the organiser asked for it), but it is now one slide, not the whole talk.

## Before you go on stage

1. Open `backend/docs/PaceGuard-Codex-5min.pptx` in presenter view. The speaker notes carry the timings. `backend/docs/PaceGuard-Codex-5min.pdf` is the fallback.
2. Open the web app and leave **Home → Watch a live session** on the start screen.
3. Notifications off, brightness up, screen mirroring on.
4. Keep `dist/PaceGuard-walkthrough.mp4` (or a fresh screen recording) on the laptop in case the live demo fails.
5. Open the repo in VS Code with `backend/tests/daily-loss.test.ts` and `backend/research/results/RESULTS.md` in tabs, for questions.
6. Run `cd backend && npm test` once beforehand. Expect **15 files, 66 tests**.

## Run of show (5:00)

| Time | Slide / screen | Say |
|---|---|---|
| 0:00–0:20 | **1 · Title** | "I'm Gbenga, an applied ML and AI engineer with a PhD in biomedicine. Research training is why this product is evidence-first. PaceGuard is a read-only guardrail app for traders, and for the brokers who must show regulators they watch for risky trading. Five minutes: what I shipped with Codex, how I tested whether it needed a model, and what that test found." |
| 0:20–0:55 | **2 · The problem** | "Traders write limits before a session; emotion edits them during it. Regulators now ask brokers to show they watch for this. PaceGuard never places, blocks or recommends. It shows the exact trade where a written limit was crossed, with the evidence: the observed value, the limit, the window, the rule version. That's a record a broker can hand a regulator." |
| 0:55–1:40 | **3 · What shipped**, then **live demo** (40s) | "10 screens, seven commitments plus four patterns, 66 tests, a deterministic engine." Switch to the app: **Start session → skip to end**. At **trade 12**: "Three limits cross at once: a $2.60 stake against $2, the daily loss, and a re-entry 12 seconds after a loss." **Open the evidence → What if you'd paused?** "Stopping at the first flag, trade 9, ends at −$4.32. That's arithmetic on trades that happened, not a prediction." Back to slides. |
| 1:40–2:35 | **4 · How I evaluated it** | "The obvious question for an AI engineer: should this be a model? So I built the eval before the model. I simulated 300 traders whose risky episodes come from a hidden state, not from my rules, so the rules can't grade themselves. Every detector gets the same false-alert budget, and I split by trader, so nobody is in both training and test. Rules: 86% recall. The windowed MLP: 89% recall with fewer false alerts (3.4 vs 7.9 per 100 steady trades). The HMM 76. All simulated, and the slide says so." |
| 2:35–3:35 | **5 · What the eval found** | "Then I looked at what the rules missed. 35 of 40 misses came after the same commitment had already fired earlier in the session. The app used to alert once per commitment per session, so it went quiet. That was an alerting decision, not a missing model. I adopted re-arming: the app now alerts again when a commitment goes from clear to breached. That lifts recall to 93% with no training data, at 9.6 instead of 7.9 false alerts per 100 steady trades. Every rule also shows its calibration from the simulated benchmark, including the loss-streak rule's weak precision, and the broker audit report exports the evidence with a SHA-256 digest. On the right, change-point detection with no labels finds where behaviour shifts, usually within two trades. The learned models need labelled episodes; real traders don't come with labels. So the rules stay in the risk path, and the models stay as the benchmark." |
| 3:35–4:30 | **6 · Built with Codex** | "Four moves. Constrain first: the agent read the same non-negotiables I did. Durable context: the Agent Skills, including the benchmark and the parser, so it stopped relearning the repo. Tests as the boundary: 66 of them; one pins every number in the demo you just saw. And the risk path stayed mine. One example: a *daily* loss limit sounds trivial until you ask whose day it is. 23:30 UTC is already 07:30 the next morning in Kuala Lumpur. I asked the agent to list the edge cases for a per-day total across timezones, and that was one of them. I own the numbers and the review; the agent owns the breadth." |
| 4:30–5:00 | **7 · Close** | "PaceGuard never places, blocks or recommends a trade. It's a mirror for the trader and an audit trail for the broker. The evaluation is in the repo under `backend/research/`, labelled simulated. The app is on the QR code. Start with `backend/.agents/skills/spec-driven-feature`. Thank you." |

**If you run long:** cut the "What if you'd paused?" beat in the demo, and drop the MLP and HMM numbers on slide 4. **Do not cut slide 5.** It is the point of the talk.

**If the live demo fails:** play the walkthrough video for 30 seconds, or stay on slide 3 and point at the screenshot. Trade 12 is visible on slide 1.

## Numbers you can be asked about

All benchmark numbers are from **simulated** traders. Source: `backend/research/results/RESULTS.md`. Test set: 60 held-out traders, 17,168 trades, 288 episodes.

| Detector | Recall (95% CI) | Precision | False alerts / 100 steady trades |
|---|---|---|---|
| PaceGuard rules | 86.1% (81.4–90.6%) | 26.1% | 7.9 |
| Rules, re-armed alerts (variant) | 93.1% (90.5–95.7%) | 29.6% | 9.6 |
| Windowed MLP | 89.2% (86.0–92.3%) | 37.1% | 3.4 |
| Gaussian HMM | 76.4% (72.4–80.0%) | 21.4% | 5.9 |
| Random alerts | 52.4% | 13.6% | 9.2 |

- **Change points (BOCPD, no labels):** 49% precision vs 16% for random, 74% recall vs 23%, median delay 2 trades.
- **Ablation:** dropping rapid re-entry costs 15 points of recall, the most of any rule. The loss-streak rule alone has 10% precision, below the 13% base rate.
- **What the live session proves** (pinned by `backend/tests/replay.test.ts`):

| Trade | Commitment crossed | Session P/L |
|---|---|---|
| 9 | Loss-streak pause (3 losses) | −$4.32 |
| 11 | Trade frequency (11 vs 10/hour), stake raised after a loss ($2.00 after $1.30) | −$7.62 |
| 12 | Maximum stake ($2.60 vs $2), daily loss limit (−$10.22 vs −$8), rapid re-entry (12s vs 60s) | −$10.22 |
| 21 | Session duration (46 vs 45 minutes) | −$8.91 |

## Questions worth pre-loading

Keep the answers short; this is a meetup, not a judging panel.

**"Simulated data? How do you know it says anything about real traders?"** — It doesn't prove the real numbers. It tests the *method*: the episodes come from a hidden state the rules never see, so the benchmark can't flatter them. Real validation needs labelled real sessions. My own Demo account has 12 trades, which is too few. The next step is 150 to 300 demo trades with the breaches written down before I look at the results.

**"The MLP had more recall and fewer false alerts. Why not ship it?"** ? Because it was trained on labels that exist only in the simulator. Real traders don't come with labelled episodes, and the rules need none. A model in the risk path also has to explain each flag to a regulator; "the threshold was $2 and the stake was $2.60" does that, a score doesn't. The model stays as the yardstick the rules are measured against.

**"Have you shipped the re-armed alerts?"** — Yes. The app now re-arms alerts: it alerts again whenever a commitment goes from clear to breached. That lifts simulated recall from 86.1% to 93.1%, at 9.6 instead of 7.9 false alerts per 100 steady trades. The eval made the trade-off visible, and I took it.

**"Where does an LLM fit, then?"** — Outside the risk path. I built a commitment parser in `backend`: the trader writes limits in plain English, Claude proposes the numbers, deterministic bounds checks reject anything out of range, and the trader must confirm. It has a 99-case gold set and a grader that counts false fills, meaning a number the trader never stated. I haven't run the paid eval yet, so I won't quote a score.

**"Does it catch breaches live, or only after an import?"** - This demo build replays labelled synthetic closed-trade sessions through the same deterministic engine; it deliberately does not connect a live broker account.

**"If it doesn't block trades, won't a tilting trader ignore it?"** — Self-directed traders reject hard lockouts, and brokers avoid blocking orders for execution-liability reasons. What traders lack is visibility in the moment and proof afterwards. "Stopping at trade 9 would have ended at −$4.32" turns discipline into arithmetic, not advice. For the broker, the same flag is the evidence regulators ask for.

**"What did you build versus what did Codex build?"** — I set every number and every boundary, designed the eval, reviewed every diff, and owned the decision to keep the engine deterministic. The agent carried breadth: edge-case enumeration, test coverage, the API scaffolding, the audit export and the parser eval.

## If there is spare time: live Codex task (~35s)

Prompt to give Codex in the repo:

> Add boundary tests for the `daily_loss_limit` rule in `backend/src/sdk/engine`. A session whose net result is exactly −$8.00 must not breach an $8 limit; one at −$8.01 must. When it breaches, the evidence must report the observed net result, the configured limit and the comparison window. Put the tests in `backend/tests/` and run `npm test`.

`backend/tests/daily-loss.test.ts` covers cross-session totals and timezone grouping but not the exact −$8.00 / −$8.01 boundary, so this is real, unwritten work. Show the prompt, the diff, you reading it, and `npm test` going green.

## Boundaries to state if asked

- The stage demo uses synthetic, labelled data. All benchmark figures are from simulated traders.
- The demo app uses synthetic, labelled data only; no live account or broker credential is connected.
- Read-only: PaceGuard never places, blocks, delays or recommends trades.
- It describes observable behaviour; it does not infer emotion, diagnose or predict outcomes.
- It never silently mixes simulated trades with real account trades.
- No model is in the risk path. The learned models live in `backend/research/` as a benchmark; the LLM parser only proposes commitments for the trader to confirm.
