---
name: notifications-and-alerts
description: Work on behavioural notifications and desktop alerts: permission, unread bell, notification list and click-through navigation. Use when editing web/src/core/lib/desktopNotify.ts, web/src/screens/Notifications.tsx, Home.tsx's bell, App.tsx navigation wiring, the notification store actions, or the notifications table/mirror.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Notifications and alerts

Notifications surface a behavioural event the user already opted into. They are prompts,
not pressure: no urgency, no shame, no engagement streaks.

## Files

- `web/src/core/lib/desktopNotify.ts` — `isDesktopNotificationSupported`,
  `getDesktopPermission`, `requestDesktopPermission`, `sendDesktopNotification`,
  `setDesktopNavigator`, `goTo`.
- `web/src/screens/Notifications.tsx` — list, mark read, link to evidence.
- `web/src/screens/Home.tsx` — unread bell and count.
- `web/src/App.tsx` — `DesktopNavigation` wires clicks to the router.
- `web/src/core/store/useStore.ts` — `markNotificationRead`,
  `markAllNotificationsRead`, notification creation.
- `supabase/migrations/0002_backend.sql` — `notifications` table.

## Invariants

1. Ask permission only from an explicit user action; never on load.
2. Handle `unsupported` and `denied` without breaking the app.
3. A click navigates to the related event/trade; it must work after a reload.
4. No dark patterns: no urgency, loss-aversion or streak framing in title/body.
5. Simulated data stays labelled if a notification references it.

## Changing alerts

1. Create a notification from a behavioural event, not a timer or a marketing trigger.
2. Deduplicate by event id/`dedupeKey` so a re-analysis does not spam.
3. Keep the in-app list and desktop notification content consistent.
4. Test unsupported/denied paths and the click-through path.

## Verify

```bash
npm test
npm run typecheck
```

Manually: trigger an event with notifications enabled, click the alert, confirm the right
screen opens; then deny permission and confirm no console errors.
