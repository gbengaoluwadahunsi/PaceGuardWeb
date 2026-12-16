---
name: accessibility-and-theme
description: Work on accessibility and theming: WCAG 2.1 AA contrast on both themes, status not conveyed by colour alone, labels and roles, focus, touch targets and reduced motion. Use when editing frontend/src/core/lib/theme.ts, styles.css, components/ui.tsx, AppShell.tsx, or any screen's markup.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Accessibility and theme

Accessibility is a constitution principle, not a polish pass. Apply it to every screen you
touch, in both light and dark themes.

## Files

- `frontend/src/core/lib/theme.ts` — design tokens.
- `frontend/src/styles.css` — Tailwind layer and global styles.
- `frontend/src/components/ui.tsx` — buttons, badges, inputs, cards.
- `frontend/src/components/AppShell.tsx` — navigation and layout.
- `frontend/src/screens/*.tsx` — per-screen markup.

## Requirements

1. WCAG 2.1 AA contrast on text and meaningful UI in **both** themes.
2. Status is never conveyed by colour alone: pair every tone with a text label or icon
   that also has an accessible name.
3. Interactive elements are real buttons/links with discernible names; icons get
   `aria-label` or visible text.
4. Visible keyboard focus; logical tab order; no focus traps.
5. Touch/click targets are comfortably sized (about 44px where practical).
6. Charts and gauges have a text equivalent (values, not just colour bars).
7. Respect `prefers-reduced-motion` for the streaming/replay animations.

## Changing a screen

1. Reuse `components/ui.tsx` primitives instead of new one-off styled elements.
2. Check the dark theme as well as the light theme; tokens should drive both.
3. Add a label to any new badge or status dot.
4. Verify with keyboard only: tab to every control and activate it.
5. If you add a colour, check its contrast against the token it sits on.

## Gotchas

- A red/green dot alone is not a status; the label must say what happened.
- Simulated data must stay labelled for screen readers too, not just visually.
- Hover-only affordances are invisible to keyboard and touch users.

## Verify

```bash
npm run build
npm run typecheck
```

Manually: keyboard-only pass, dark theme pass, and a narrow viewport pass on the affected
flow.
