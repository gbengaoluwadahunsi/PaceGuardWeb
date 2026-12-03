# Organizer Submission

**To:** Siow Yen Chong, Codex Ambassador, Malaysia  
**From:** Gbenga Oluwadahunsi  
**Demo:** PaceGuard — behavioural intelligence for self-directed trading

## Short description

PaceGuard lets a trader write a Trading Constitution, then compares their own trading activity with those commitments. The walkthrough shows a labelled simulation of a **Deriv-style demo session** (not connected to a Deriv account) that breaches the trader’s own **$2 maximum stake** and **$8 daily loss limit**, with evidence, confidence, related trades, and an optional reflection or voluntary pause. No live account details are needed.

## Recording artifact

- Video: `dist/PaceGuard-walkthrough.mp4` (25 seconds, silent).
- Stills: `dist/PaceGuard-walkthrough-title.png`, `dist/PaceGuard-walkthrough-demo.png`, `dist/PaceGuard-walkthrough-breach.png`.
- APK: https://expo.dev/accounts/pollecode/projects/paceguard/builds/64b2fd07-7de0-4799-ab77-e7eb684f5102

## What to send

1. **Short recording** — follow `docs/demo-script.md` (~90 seconds).
2. **One sentence on the live demo** — “PaceGuard flags a breach of a trader’s own risk limits in a labelled simulation of a Deriv demo environment and shows the evidence without placing, blocking or recommending trades.”
3. **One concrete Codex example** — “Codex helped port the seven behavioural rules into a deterministic TypeScript engine and add tests proving the escalation fixture triggers all seven commitments while the calm fixture triggers zero; it also helped scaffold the Fastify API routes and encrypted Deriv token handling.”

## Why this fits the request

- The breach is against the trader’s **own** limits, not generic advice.
- The demo uses simulated Deriv-style data, not a live Deriv account, which Siow explicitly said is acceptable.
- The app never places, blocks, or recommends trades.
- Every insight shows evidence and uncertainty.
- The flow is recording-friendly: **Home → Watch a live session → Start session**. Trades stream in and each commitment flips when it is crossed.

## Current status

- Android preview APK built with EAS: https://expo.dev/accounts/pollecode/projects/paceguard/builds/64b2fd07-7de0-4799-ab77-e7eb684f5102
- Guided demo, Constitution, evidence, notifications, cooldown, local persistence, Supabase sync, realtime and API code are implemented.
- Read-only import of **closed history** from a Deriv **Demo** account and MT5 trade-history reports is implemented; real-money accounts are rejected.
- Continuous live Deriv trade monitoring remains a production follow-up; it is not required for this demonstration and no live account is used.
