---
name: evidence-and-reflection
description: Work on behavioural evidence, event detail, acknowledgement, reflection and voluntary cooldown. Use when editing web/src/screens/EventDetail.tsx, Cooldown.tsx, web/src/components/EventCard.tsx, the event/intervention/cooldown store actions, or the apps/api intervention and cooldown routes.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Evidence and reflection

Every signal must trace to observable events, a named rule, a versioned threshold and a
comparison window. The user can acknowledge, reflect, or start a voluntary pause. None of
these actions blocks or places a trade.

## Files

- `web/src/screens/EventDetail.tsx` — evidence, related trades, acknowledge, reflect,
  cooldown.
- `web/src/screens/Cooldown.tsx` — voluntary pause screen.
- `web/src/components/EventCard.tsx` — event summary card.
- `web/src/core/store/useStore.ts` — `acknowledgeEvent`, `recordReflection`,
  `startCooldown`, `endCooldown`, `getActiveCooldown`.
- `web/src/core/types.ts` — `EvidenceItem`, `BehaviouralEvent`, `Intervention`, `Cooldown`.
- `apps/api/src/app.ts` — `GET /behaviour/events`, `GET /behaviour/events/:id`,
  `POST /interventions/:id/acknowledge`, `POST /interventions/:id/reflect`,
  `POST /interventions/cooldown`.

## Evidence contract

An `EvidenceItem` has `metric`, `observedValue`, `comparisonValue`, `unit`, `explanation`
and optional `sampleCount`. Every triggered rule emits at least one item; never show a
flag without its numbers.

## Changing the flow

1. Keep the three responses distinct: acknowledge (seen), reflect (free text, max 2000),
   cooldown (optional time box, 1-120 minutes).
2. Reflection updates both the intervention and the linked behavioural event; keep that
   pair in sync.
3. A cooldown is a pause, not a lock. Copy must say it is optional and self-directed.
4. Preserve `relatedTradeIds` so the detail view can show the exact trades.
5. Add tests for any new state transition; the store is the source of truth.

## Tone rules

- Describe observable behaviour; never infer emotion, diagnose, shame, or predict.
- No urgency, streaks for engagement, or loss-aversion framing.
- Colour never carries status alone; pair it with a label.

## Verify

```bash
npm test
npm run typecheck
```

For API route changes also run the `apps/api` suite.
