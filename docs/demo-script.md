# PaceGuard demo script — Build Smarter Fintech with AI

**Event:** Friday 18 December 2026, Deriv HQ, Cyberjaya (Codex Malaysia Community)
**Slot:** 3–5 minute walkthrough, synthetic data only
**One line:** PaceGuard checks trades against written risk limits, trade by trade, and shows the evidence: a mirror for the trader, an audit trail for the broker. It never places, blocks or recommends a trade.

> **Emphasis for this room.** The organiser asked that the talk show *how an AI coding agent helped build the application*, and most of the audience works in fintech. So the product demo earns the right to the real point: **money rules are exact arithmetic, which is exactly what makes them safe to hand to an agent — every rule has a boundary you can pin with a test.** Budget ~90 seconds for the build story. It is the thesis, not an appendix.

## Before you go on stage

1. Open the web app and finish onboarding once, so no first-run screens appear.
2. Open **Home → Watch a live session** and leave it on the start screen.
3. Notifications off, brightness up, screen mirroring on.
4. Keep `dist/PaceGuard-walkthrough.mp4` (or a fresh screen recording) on the laptop as a fallback.
5. Open the PaceGuard repo in VS Code with the Codex extension (or the Codex CLI), terminal ready, and `tests/daily-loss.test.ts` already open in a tab.
6. Run `npm test` once beforehand and leave the green result on screen. Expect **8 files, 32 tests**.
7. Record the Codex segment in advance. If the venue Wi-Fi fails, you play the recording and keep talking.

## Using your own Deriv Demo account

If a Deriv Demo account is synced (Profile → Connect → **Connect & sync Deriv Demo**), the live screen opens on **My Deriv Demo** and replays your latest demo session instead of the simulation, with a "Deriv Demo · account ID" badge. To make it a strong demo:

- Before the event, trade a short session on the Deriv Demo account that deliberately crosses your limits (for example three losses in a row, then a stake above your maximum).
- Have at least 20 earlier demo trades: they form the baseline. With fewer, baseline-based rules report lower confidence.
- Sync on the morning of the event, while you still have reliable Wi-Fi. The replay itself needs no network.
- Keep **Escalation** on the same switch as the fallback. Its story is fixed and needs no account.

## Run of show (about 5 minutes)

| Time | On screen | Say |
|---|---|---|
| 0:00–0:25 | Landing (`/`) | "MT4, MT5 and Deriv give traders charts and fast execution. Nobody loses an account for want of a 21st timeframe — they lose it in 30 minutes of tilt, doubling stakes after a loss and ignoring the stop they set before the session. PaceGuard sits beside the account, read-only, and catches the exact trade where the trader breaks their own plan. And for brokers, regulators now ask for proof they watch for exactly this, so every flag is a versioned record they can show." |
| 0:25–0:50 | Constitution (`/constitution`) | "The trader writes their limits down once: $2 max stake, $8 daily loss, 10 trades an hour, 3 losses, 60-second re-entry, 45-minute session. **Seven commitments, each with a number.** Hold that thought — those numbers are why an agent could help me build this." |
| 0:50–2:05 | Live session (`/demo`) → **Start session** | Let the trades stream. Point at the gauges filling toward each limit. At **trade 9**: "First flag — the trader hit their own three-loss pause point. Down $4.32." At **trade 12**: "Three commitments cross at once: a $2.60 stake against a $2 maximum, the daily loss limit, and a re-entry 12 seconds after a loss." |
| 2:05–2:35 | Session summary → **Open the evidence** | "Seven of seven crossed. The first warning came three trades before the money limits broke. Every flag carries its evidence: observed value, the trader's limit, the comparison window, the confidence." Then scroll to **What if you'd paused at the first flag?** — "Stopping at trade 9 would have ended the session at −$4.32. The twelve trades after it cost another $4.59. That's arithmetic on trades that happened, not a prediction." |
| 2:35–2:45 | **Calm → Skip to end** | "And a steady session stays quiet. No false alarms." |
| 2:45–4:15 | **VS Code + Codex** | The build story below. This is the segment the room came for. |
| 4:15–4:40 | Fingerprint footer, then `/why` | "Same ordered trades, same Constitution, engine `pg-engine-1.0.0` — always the identical evidence and fingerprint. That reproducibility is what made the agent's work reviewable instead of a leap of faith." |

If you are running long, cut the **Calm** beat (2:35–2:45) and shorten the Constitution beat. **Do not cut the Codex segment.**

## The build story with Codex (2:45–4:15)

Three beats. Say the thesis, show the receipt, then run it live.

### Beat 1 — the thesis (~20s)

> "Here's the part I think transfers to anything you're building in fintech. I did **not** use a model to judge trading behaviour — no LLM deciding whether someone is tilting. Checking whether a $2.60 stake exceeds a $2 limit, or whether −$8.01 crosses an −$8.00 floor, is exact arithmetic. Fuzzy classification would be a liability there.
>
> But that same exactness is what made the code safe to build *with* an agent. Every rule has a boundary. A boundary is a test. So the loop was: write the rule as a number, have Codex write the implementation and the boundary tests, then review the diff against the number."

### Beat 2 — the receipt (~35s)

Open [`tests/daily-loss.test.ts`](../tests/daily-loss.test.ts) and scroll to the second test — *"groups by the profile timezone, not UTC"*.

> "This is my favourite thing in the repo. A **daily** loss limit sounds trivial until you ask whose day it is. 23:30 UTC is already 07:30 the next morning in Kuala Lumpur — so a trader here can blow through a daily stop twice and the naive version never notices. Everyone in this room has shipped that bug.
>
> I didn't think of that case. I asked the agent to enumerate the edge cases for a per-day aggregate across timezones, and this was one of them. That's the division of labour I'd argue for: **I own the numbers and the review, the agent owns the breadth** — the cases I'd have found in production instead of in a test."

Then show the scale, briefly: ~10,300 lines of TypeScript in `web/src`, a 1,251-line deterministic engine, 16 screens, 8 test files, 32 tests.

### Beat 3 — live (~35s)

Prompt to give Codex in the repo:

> Add boundary tests for the `daily_loss_limit` rule in `web/src/core/engine`. A session whose net result is exactly −$8.00 must not breach an $8 limit; one at −$8.01 must. When it breaches, the evidence must report the observed net result, the configured limit and the comparison window. Put the tests in `tests/` and run `npm test`.

This is genuinely unwritten work — `tests/daily-loss.test.ts` currently covers cross-session aggregation and timezone grouping, but not the exact −$8.00 / −$8.01 boundary. So the segment is a real task, not a replay.

Show, in order: **the prompt → the diff Codex proposes → you reading it → `npm test` going green.**

> "Thirty seconds, and the boundary is now pinned forever. Note what I did there — I read the diff. The agent wrote more test than I would have bothered to write by hand, and I still checked every number against the limit I'd set. That's the whole method."

Close on [`tests/replay.test.ts`](../tests/replay.test.ts):

> "And this one pins the demo you just watched — eight assertions on the exact trades and dollar figures. If a change breaks the story I tell on stage, the test fails before I do."

## What the live session proves (pinned by `tests/replay.test.ts`)

| Trade | Commitment crossed | Session P/L |
|---|---|---|
| 9 | Loss-streak pause (3 losses) | −$4.32 |
| 11 | Trade frequency (11 vs 10/hour), stake raised after a loss ($2.00 after $1.30) | −$7.62 |
| 12 | Maximum stake ($2.60 vs $2), daily loss limit (−$10.22 vs −$8), rapid re-entry (12s vs 60s) | −$10.22 |
| 21 | Session duration (46 vs 45 minutes) | −$8.91 |

If any of these change, the replay test fails before the demo does.

## Questions worth pre-loading

Keep these short; this is a meetup, not a judging panel.

**"Why not use an LLM to detect emotional trading?"** — PaceGuard deliberately never guesses emotion or diagnoses a mental state. It measures observable behaviour — stake escalation, rapid re-entry, frequency spikes, loss streaks — with deterministic rules, so every flag is transparent, auditable and backed by exact numbers. The AI went into *building* the rules, not into judging the trader.

**"Does it catch breaches live, or only after an import?"** — It syncs closed trades from a Deriv **Demo** account and from MT5 trade-history reports. The live replay runs each trade through the same deterministic engine as it settles; the Fastify API and Supabase Realtime layers in `apps/api` are scaffolded for continuous monitoring.

**"If it doesn't block trades, won't a tilting trader ignore it?"** — Self-directed traders reject hard lockouts and brokers avoid blocking orders for execution-liability reasons. What traders lack is in-the-moment visibility plus after-the-fact financial proof. "Stopping at trade 9 would have ended at −$4.32; the next twelve trades cost another $4.59" turns discipline into arithmetic rather than advice. For the broker, the same flag is the evidence regulators ask for: the rule, the threshold, the trades and the engine version.

**"Is this for traders or for brokers?"** — Both, from the same engine. A trader uses it to see where their plan broke. A broker uses the same versioned evidence to show a regulator that client trading behaviour was monitored. Today it reads Deriv Demo, MT5 demo history and Alpaca Paper; a multi-client broker view is the next step, not something built yet.

**"What did you actually build versus what did Codex build?"** — Answer it plainly: you set every number and every boundary, reviewed every diff, and owned the architecture decision to keep the engine deterministic. The agent carried breadth — edge-case enumeration, test coverage, the Fastify route scaffolding, encrypted Deriv token handling, the MT5 parser.

## Boundaries to state if asked

- The stage walkthrough uses synthetic, labelled data. The optional live sync keeps a read-only Deriv **Demo** Options connection open and merges newly **closed** trades into the session every ~20 seconds (real-money accounts are rejected); MT5 demo accounts use the history-report import.
- Read-only: PaceGuard never places, blocks, delays or recommends trades.
- It describes observable behaviour; it does not infer emotion, diagnose or predict outcomes.
- It never silently mixes simulated trades with real account trades.
- Server-side OAuth and normalised ingestion remain in `apps/api` for production; the current live sync runs in the browser for a Demo account.
