---
name: demo-walkthrough
description: Prepare or deliver the PaceGuard Codex/Deriv stage demo. Use when working on docs/demo-script.md or docs/organizer-submission.md, rehearsing the run of show, updating the pinned replay trades, preparing the live Codex boundary-test segment, or checking pre-stage fallbacks.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Demo walkthrough

Event: Codex Malaysia community meetup at Deriv HQ, 18 December 2026. Slot: about five
minutes, synthetic or Deriv Demo data only. The organiser asked to show how an AI coding
agent helped build the app.

## The thesis

Do not claim an LLM judges trading. Say the opposite: every rule is exact arithmetic, so
every rule has a boundary, and a boundary is a test. The agent carries breadth (edge cases,
tests, scaffolding); the human owns the numbers and the review.

## Run of show (~5 min)

1. `0:00-0:25` Landing `/` — the problem in one breath.
2. `0:25-0:50` Constitution `/constitution` — seven commitments, each with a number.
3. `0:50-2:05` Demo `/demo` — stream trades; call trade 9, 12.
4. `2:05-2:35` Summary -> evidence -> what-if.
5. `2:35-2:45` Calm scenario — no false alarms. Cut this beat if running long.
6. `2:45-4:15` VS Code + Codex — the build story. Do not cut.
7. `4:15-4:40` Fingerprint footer and `/why`.

## Pinned demo facts

`tests/replay.test.ts` pins these; if it is red, the demo story changed.

| Trade | Commitment | Session P/L |
|---|---|---|
| 9 | loss-streak pause | -$4.32 |
| 11 | trade frequency + post-loss escalation | -$7.62 |
| 12 | max stake + daily loss + rapid re-entry | -$10.22 |
| 21 | session duration | -$8.91 |

Scale: about 10,300 lines in `web/src`, a 1,191-line engine, 16 screens, 8 test files,
32 tests.

## Codex segment

1. Beat 1: the thesis, about 20 seconds.
2. Beat 2: open `tests/daily-loss.test.ts` and show "groups by the profile timezone, not
   UTC". A daily limit needs a day; whose day is it? 23:30 UTC is 07:30 in Kuala Lumpur.
3. Beat 3: ask Codex to add the exact -$8.00 / -$8.01 boundary test for
   `daily_loss_limit` in `web/src/core/engine`. Show prompt -> diff -> read it -> `npm test`
   green.
4. Close on `tests/replay.test.ts`: it pins the demo trades and figures.

The daily-loss boundary is real work (the current test covers cross-session aggregation
and timezone grouping, not the exact boundary). Rehearse it; do not fake it.

## Before stage

- Finish onboarding once; leave Home on the live-session start screen.
- Run `npm test`; expect 32 passing tests in 8 files.
- Have a screen recording as a fallback for venue Wi-Fi.
- Open the repo with the Codex extension, `tests/daily-loss.test.ts` in a tab.
- Notifications off, brightness up, mirroring on.

## Boundaries to state if asked

- Labelled simulation; optional read-only Deriv **Demo** sync. Real-money accounts are
  rejected.
- Read-only: never places, blocks, delays or recommends a trade.
- Describes observable behaviour; does not infer emotion, diagnose or predict.
- Never silently mixes simulated and real trades.

## If a fact changes

Update `docs/demo-script.md` only after the test suite confirms the new truth. Never edit
`tests/replay.test.ts` expected values to fit a talk.
