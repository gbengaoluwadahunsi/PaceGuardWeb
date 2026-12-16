---
name: trusted-api
description: Work on the minimal Fastify API in backend: health server, commitment parser module, config and .env.example. Use when editing backend/src/app.ts, server.ts, config.ts, commitmentParser.ts, commitmentParser.test.ts or backend/package.json.
license: Proprietary
metadata:
  author: paceguard
  version: "1.1"
---

# API (`backend`)

The API is intentionally small: a Fastify health server, the read-only assessment endpoint
and the pure commitment parser module. There is no auth, database or Deriv OAuth server code
in the current demo build.

## Files

- `backend/src/server.ts` - boot and graceful shutdown.
- `backend/src/app.ts` - `buildApp` with `GET /health` and `POST /v1/assess`.
- `backend/src/assess.ts` - validates posted trades/commitments, runs the shared
  deterministic engine and returns evaluations, evidence, events and fingerprint.
  Refuses mixed simulated/live batches.
- `backend/src/config.ts` - `PORT` and optional `ANTHROPIC_API_KEY`.
- `backend/src/commitmentParser.ts` - LLM translation of plain-language commitments into
  a proposal, with deterministic bounds checks. Its eval lives in `backend/research/llm/`.
- `backend/src/commitmentParser.test.ts`, `health.test.ts`, `assess.test.ts`.
- `backend/.env.example`.

## Invariants

- No secrets in response bodies or logs; `ANTHROPIC_API_KEY` is server-side only and must
  never be prefixed with `VITE_` or `EXPO_PUBLIC_`.
- The parser output is always a proposal (`requiresConfirmation: true`); bounds failures
  are withheld, never clamped.
- Do not add a route that returns secrets or trade tokens to the client.

## Commands

`backend` is excluded from the root Vitest config. Run its own suite:

```bash
cd backend
npm test
npm run typecheck
npm run build
npm run dev
```

## Gotchas

- The root `.env` is for the web app; the API reads `backend/.env`.
- `ANTHROPIC_API_KEY` is optional; without it the parser eval cannot call the model.
