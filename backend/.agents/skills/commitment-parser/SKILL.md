---
name: commitment-parser
description: Work on the LLM that turns a trader's plain-language commitments into a proposed Constitution, and on its eval. Use when editing backend/src/commitmentParser.ts, backend/research/llm/ (cases.jsonl, grade.ts, run-eval.ts), changing the parser prompt or model, adding eval cases, or reporting parser results.
license: Proprietary
metadata:
  author: paceguard
  version: "1.0"
---

# Commitment parser

`trader's words -> LLM translation (proposal) -> deterministic bounds check -> trader confirms -> engine`

The LLM only translates. It never sees trades and never decides a breach. The engine does
that, unchanged.

## Files

- `backend/src/commitmentParser.ts` — schema, system prompt, `parseCommitments`,
  `applyBounds`, `renderCommitments`. `PARSER_PROMPT_VERSION` names the prompt.
- `backend/src/commitmentParser.test.ts` — bounds boundary tests, route auth.
- `backend/research/llm/cases.jsonl` — 99 hand-written gold cases.
- `backend/research/llm/grade.ts` — deterministic grader (no LLM judge), `splitOf`.
- `backend/research/llm/run-eval.ts` — runner: `--split`, `--effort`, `--repeats`, `--roundtrip`, `--dry-run`.
- `backend/tests/research-llm-grade.test.ts` — grader and gold-set checks (offline).

## Invariants

1. **Never fill an unstated field.** False fills are the safety metric. A prompt change
   that raises them is a regression, whatever else improves.
2. **Unclear means null plus a question.** Unsupported means listed, not mapped.
3. **Out-of-range values are withheld, never clamped.** `COMMITMENT_BOUNDS` must match
   `backend/src/sdk/lib/validation.ts`.
4. **The response is a proposal** (`requiresConfirmation: true`). Nothing activates a
   Constitution without the trader.
5. **The key is server-side only** (`ANTHROPIC_API_KEY` in `backend`). Never `VITE_*` or
   `EXPO_PUBLIC_*`. Never log the trader's text.
6. **Tune on dev, report test.** Never edit a gold answer to make a run pass. If a gold
   answer is genuinely wrong, fix it in its own commit and say why.

## Changing the prompt or model

1. Bump `PARSER_PROMPT_VERSION`.
2. `npm run research:llm -- --split dev --dry-run`, then run dev. Read `SUMMARY.md` failures.
3. Iterate on dev only. When done, run `--split test --repeats 3 --roundtrip` once and report it.
4. Keep the old and new results folders, so the change can be compared.

Every run costs money: get the user's OK and give the dry-run estimate first.

## Verify

```bash
cd backend && npm test && npm run typecheck
npm test   # repo root: grader + gold set
```
