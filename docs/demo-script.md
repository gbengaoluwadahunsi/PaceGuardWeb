# PaceGuard demo script — Build Smarter Fintech with AI

**Event:** Friday 18 December 2026, Deriv HQ, Cyberjaya (Codex Malaysia Community)
**Slot:** 3–5 minute walkthrough, synthetic data only
**One line:** PaceGuard watches a trader's own risk limits, trade by trade, and shows the evidence. It never places, blocks or recommends a trade.

## Before you go on stage

1. Install the latest preview APK on the demo phone and finish onboarding once.
2. Open **Home → Watch a live session** and leave it on the start screen.
3. Turn the phone's volume and notifications off, brightness up, and screen mirroring on.
4. Keep `dist/PaceGuard-walkthrough.mp4` (or a fresh screen recording of the live session) on the laptop as a fallback.
5. For the Codex segment, open the PaceGuard repo in VS Code with the Codex extension (or the Codex CLI) and the terminal ready to run `npm test`.

## Using your own Deriv Demo account

If a Deriv Demo account is synced (Profile → Connect → **Connect & sync Deriv Demo**), the live screen opens on **My Deriv Demo** and replays your latest demo session instead of the simulation, with a "Deriv Demo · account ID" badge. To make it a strong demo:

- Before the event, trade a short session on the Deriv Demo account that deliberately crosses your limits (for example three losses in a row, then a stake above your maximum).
- Have at least 20 earlier demo trades: they form the baseline. With fewer, baseline-based rules report lower confidence.
- Sync on the morning of the event, while you still have reliable Wi-Fi. The replay itself needs no network.
- Keep **Escalation** on the same switch as the fallback. Its story is fixed and needs no account.

## Run of show (about 4 minutes)

| Time | On screen | Say |
|---|---|---|
| 0:00–0:30 | Live session screen | "Most traders set limits before a session and lose track of them during it. PaceGuard writes those limits into a Trading Constitution and watches the session against them. This is a seeded Deriv-style demo session: synthetic data, read-only." |
| 0:30–1:45 | Tap **Start session** | Let the trades stream. Point at the gauges filling toward each limit. At **trade 9**: "First flag: the trader hit their own three-loss pause point. The session is down $4.32." At **trade 12**: "Three commitments cross at once: a $2.60 stake against a $2 maximum, the daily loss limit, and a re-entry just 12 seconds after a loss." |
| 1:45–2:15 | Session summary, then **Open the evidence** | "Seven of seven commitments crossed. The first warning came three trades before the money limits broke. Every flag carries its evidence: the observed value, the trader's limit, the comparison window and the confidence." |
| 2:15–2:35 | Scroll to **What if you'd paused at the first flag?** | "No trading platform shows the trader this. Stopping at the first flag would have ended the session at −$4.32. The twelve trades after it cost another $4.59. That's arithmetic on the trades that happened, not a prediction." |
| 2:35–2:45 | Back on the replay, tap **Calm → Skip to end** | "And a steady session stays quiet. No false alarms." |
| 2:30–3:45 | Switch to VS Code + Codex | The Codex example below. |
| 3:45–4:15 | Fingerprint footer on the replay screen | "Because the engine is deterministic, the same seed and the same Constitution always give the same evidence. That's what makes these rules testable, and it's why Codex can safely work on them." |

If time is short, use **Skip to end** on the replay and go straight to the summary.

## The Codex example (test a risk rule)

Only present this if you have actually done it with Codex. Record it beforehand so you can show the recording if live Wi-Fi fails.

Prompt to give Codex in the PaceGuard repo:

> Add boundary tests for the `daily_loss_limit` rule in `src/engine`. A session whose net result is exactly −$8.00 must not breach an $8 limit; one at −$8.01 must. When it breaches, the evidence must report the observed net result, the configured limit and the comparison window. Put the tests in `tests/` and run `npm test`.

What to show: the prompt, the diff Codex proposes, you reading it, and the passing test run. What the audience learns: give the AI a deterministic engine and precise boundaries, and it can write tests that pin down money rules instead of guessing.

## What the live session proves (pinned by `tests/replay.test.ts`)

| Trade | Commitment crossed | Session P/L |
|---|---|---|
| 9 | Loss-streak pause (3 losses) | −$4.32 |
| 11 | Trade frequency (11 vs 10/hour), stake raised after a loss ($2.00 after $1.30) | −$7.62 |
| 12 | Maximum stake ($2.60 vs $2), daily loss limit (−$10.22 vs −$8), rapid re-entry (12s vs 60s) | −$10.22 |
| 21 | Session duration (46 vs 45 minutes) | −$8.91 |

If any of these change, the replay test fails before the demo does.

## Boundaries to state if asked

- The stage walkthrough uses synthetic, labelled data. The optional live sync keeps a read-only Deriv **Demo** Options connection open and merges newly **closed** trades into the session every ~20 seconds (real-money accounts are rejected); MT5 demo accounts use the history-report import.
- Read-only: PaceGuard never places, blocks or recommends trades.
- It describes observable behaviour; it does not infer emotion, diagnose or predict outcomes.
- Server-side OAuth and normalised ingestion remain in `apps/api` for production; the current live sync runs in the browser for a Demo account.
