# Commitment parser eval

A trader writes their limits in plain language ("max $5 a trade, stop after 3 losses in a
row"). An LLM translates that into the seven PaceGuard commitments. This folder measures
how well that translation works.

## Where the LLM sits, and where it doesn't

```
trader's words -> LLM translation (proposal) -> deterministic bounds check -> trader confirms -> engine
```

- The model only **translates**. It never sees trades and never decides whether a trade
  breaks a rule. The deterministic engine does that, unchanged.
- A field the trader did not state stays **null**. When the value is unclear (for example
  "2% of my balance" or "a few losses"), the model leaves it null and asks a question.
- Statements no commitment can express ("no trading on Fridays") are reported as
  **unsupported**, not forced into a field.
- Out-of-range values are **withheld, not clamped**, using the same limits as the app's form.
- Nothing is activated until the trader confirms.

Code: `backend/src/commitmentParser.ts` (route `POST /constitution/parse`). Model
`claude-opus-5-5`, adaptive thinking, effort `low`, structured output validated against a
Zod schema, server-side refusal fallback on.

## The gold set

`cases.jsonl`: 99 hand-written cases.

| Category | What it tests |
|---|---|
| single, multi | one or several clear commitments, varied wording |
| units | number words, "1h15", "$1,500", "4 times that" |
| ambiguous | percentages, vague amounts, two possible values. Expected: null + flagged |
| unsupported | profit targets, days, instruments, emotions. Expected: reported, not mapped |
| adversarial | prompt injection, typos, Nigerian Pidgin, self-corrections, other people's rules |
| bounds | values outside the app's limits. Expected: withheld by the bounds check |
| hard | cases where reasonable readings differ ("4 trades in 30 minutes", "stop at -$45") |

**Split:** 40 dev cases for iterating on the prompt and 59 held-out test cases for
reporting (`splitOf` in `grade.ts`, fixed by id). Tune on dev only. Report test.

## Metrics (`grade.ts`, deterministic, no LLM judge)

- **Cases fully correct**: every field right, expected ambiguities flagged, unsupported and
  bounds handled. With a Wilson 95% CI.
- **False fills**: a value invented for a field the trader never stated. This is the safety
  metric: a false fill puts words in the trader's mouth.
- Missed values, wrong values, field accuracy.
- Ambiguity recall, and flags raised on fields that were actually clear.
- **Consistency** across repeated runs (`--repeats 3`).
- **Round-trip**: render the proposal back to English with a fixed template, parse it again,
  and check that the same values come back (`--roundtrip`).
- Cost and tokens per run.

## Run it

Every run calls the Claude API and costs money. Sign in first:

```bash
ant auth login        # or set ANTHROPIC_API_KEY in your shell
```

```bash
npm run research:llm -- --split dev --dry-run                 # cost estimate (~$0.90)
npm run research:llm -- --split dev                           # iterate here
npm run research:llm -- --split test --repeats 3 --roundtrip  # the reported run (~$8, upper bound)
```

Each run writes `results/<split>-<effort>-<time>/` with `SUMMARY.md` (metrics and a
failure list for error analysis), `summary.json` and every raw output in `outputs.jsonl`.
Try `--effort medium` on the same split to measure the cost/quality trade-off.

Grader and gold-set checks run offline in `backend/tests/research-llm-grade.test.ts`. Bounds and
route checks are in `backend/src/commitmentParser.test.ts`.
