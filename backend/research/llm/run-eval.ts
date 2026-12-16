import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createClient,
  PARSER_MODEL,
  PARSER_PROMPT_VERSION,
  parseCommitments,
  renderCommitments,
  SYSTEM_PROMPT,
  type ParseResult,
} from '../../src/commitmentParser';
import {
  FIELDS,
  gradeCase,
  loadCases,
  splitOf,
  summarise,
  type CaseGrade,
  type EvalCase,
  type ParserView,
  type Values,
} from './grade';

/**
 * Commitment-parser eval. Every run calls the Claude API and costs money: use --dry-run first.
 *
 *   npx tsx research/llm/run-eval.ts --split dev --dry-run
 *   npx tsx research/llm/run-eval.ts --split dev                  # iterate on the prompt here
 *   npx tsx research/llm/run-eval.ts --split test --repeats 3 --roundtrip   # report this
 *
 * Options: --split dev|test|all  --effort low|medium|high  --repeats N  --roundtrip
 *          --limit N  --concurrency N  --dry-run
 */

const PRICE_IN = 4 / 1e6;
const PRICE_OUT = 20 / 1e6;

const args = new Map<string, string>();
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const key = argv[i].replace(/^--/, '');
  const next = argv[i + 1];
  if (next && !next.startsWith('--')) {
    args.set(key, next);
    i++;
  } else args.set(key, 'true');
}
const split = (args.get('split') ?? 'dev') as 'dev' | 'test' | 'all';
const effort = (args.get('effort') ?? 'low') as 'low' | 'medium' | 'high';
const repeats = Number(args.get('repeats') ?? 1);
const roundtrip = args.get('roundtrip') === 'true';
const concurrency = Number(args.get('concurrency') ?? 4);
const limit = args.has('limit') ? Number(args.get('limit')) : Infinity;

const here = dirname(fileURLToPath(import.meta.url));
const cases = loadCases(join(here, 'cases.jsonl'))
  .filter((c) => split === 'all' || splitOf(c.id) === split)
  .slice(0, limit);

const calls = cases.length * repeats * (roundtrip ? 2 : 1);
const estIn = Math.ceil(SYSTEM_PROMPT.length / 4) + 400;
const estOut = effort === 'low' ? 900 : effort === 'medium' ? 1800 : 3500;
const estCost = calls * (estIn * PRICE_IN + estOut * PRICE_OUT);
console.log(
  `${cases.length} ${split} cases x ${repeats} repeat(s)${roundtrip ? ' + round-trip' : ''} = up to ${calls} calls to ` +
    `${PARSER_MODEL} (effort ${effort}). Estimated cost: about $${estCost.toFixed(2)} (upper bound, ignores prompt caching).`
);
if (args.get('dry-run') === 'true') process.exit(0);

function view(r: ParseResult | null): ParserView {
  const empty = Object.fromEntries(FIELDS.map((f) => [f, null])) as Values;
  if (!r) return { raw: empty, proposal: empty, ambiguousFields: [], unsupportedCount: 0, rejectedFields: [] };
  const raw = { ...r.proposal } as Values;
  for (const x of r.rejected) raw[x.field] = x.value;
  return {
    raw,
    proposal: r.proposal as Values,
    ambiguousFields: r.ambiguities.map((a) => a.field),
    unsupportedCount: r.unsupported.length,
    rejectedFields: r.rejected.map((x) => x.field),
  };
}

interface Row {
  id: string;
  repeat: number;
  text: string;
  expected: EvalCase['expected'];
  result: Omit<ParseResult, 'usage'> | null;
  error: string | null;
  grade: CaseGrade;
  roundtrip: { consistent: boolean; reparsed: Values } | null;
  usage: { input_tokens: number; output_tokens: number };
}

const NO_CREDENTIALS =
  'No working Claude API credentials. Sign in with `ant auth login` (or set ANTHROPIC_API_KEY in your shell), then rerun.';
let client: ReturnType<typeof createClient>;
try {
  client = createClient();
} catch {
  console.error(NO_CREDENTIALS);
  process.exit(1);
}
let fatal: unknown = null;

async function runOne(c: EvalCase, repeat: number): Promise<Row> {
  let result: ParseResult | null = null;
  let error: string | null = null;
  const usage = { input_tokens: 0, output_tokens: 0 };
  try {
    result = await parseCommitments(client, c.text, { effort });
    usage.input_tokens += result.usage.input_tokens;
    usage.output_tokens += result.usage.output_tokens;
  } catch (e) {
    const err = e as { status?: number; name?: string; message?: string };
    if (err.status === 401 || err.status === 403 || /credential|api key|auth/i.test(err.message ?? '')) fatal = e;
    error = `${err.name ?? 'Error'}: ${err.message ?? String(e)}`;
  }
  const v = view(result);
  let rt: Row['roundtrip'] = null;
  if (roundtrip && result && FIELDS.some((f) => v.proposal[f] !== null)) {
    try {
      const again = await parseCommitments(client, renderCommitments(result.proposal), { effort });
      usage.input_tokens += again.usage.input_tokens;
      usage.output_tokens += again.usage.output_tokens;
      const reparsed = view(again).raw;
      rt = { consistent: FIELDS.every((f) => reparsed[f] === v.proposal[f]), reparsed };
    } catch (e) {
      rt = { consistent: false, reparsed: view(null).raw };
    }
  }
  const strip = result ? (({ usage: _u, ...rest }) => rest)(result) : null;
  return { id: c.id, repeat, text: c.text, expected: c.expected, result: strip, error, grade: gradeCase(c, v), roundtrip: rt, usage };
}

async function main() {
  const jobs = cases.flatMap((c) => Array.from({ length: repeats }, (_, r) => [c, r] as const));
  const rows: Row[] = [];
  let next = 0;
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
      while (next < jobs.length && !fatal) {
        const [c, r] = jobs[next++];
        rows.push(await runOne(c, r));
        if (rows.length % 10 === 0) console.log(`  ${rows.length}/${jobs.length}`);
      }
    })
  );
  if (fatal) {
    console.error('\n' + NO_CREDENTIALS);
    process.exit(1);
  }
  rows.sort((a, b) => a.id.localeCompare(b.id) || a.repeat - b.repeat);

  const first = rows.filter((r) => r.repeat === 0);
  const summary = summarise(first.map((r) => r.grade), cases);
  const tokensIn = rows.reduce((n, r) => n + r.usage.input_tokens, 0);
  const tokensOut = rows.reduce((n, r) => n + r.usage.output_tokens, 0);
  const cost = tokensIn * PRICE_IN + tokensOut * PRICE_OUT;

  let consistency: number | null = null;
  if (repeats > 1) {
    const byId = new Map<string, Row[]>();
    rows.forEach((r) => byId.set(r.id, [...(byId.get(r.id) ?? []), r]));
    const stable = [...byId.values()].filter((rs) =>
      rs.every((r) => JSON.stringify(view(r.result as ParseResult | null).raw) === JSON.stringify(view(rs[0].result as ParseResult | null).raw))
    ).length;
    consistency = stable / byId.size;
  }
  const rtRows = first.filter((r) => r.roundtrip);
  const roundtripRate = rtRows.length ? rtRows.filter((r) => r.roundtrip!.consistent).length / rtRows.length : null;

  const runId = `${split}-${effort}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;
  const out = join(here, 'results', runId);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'outputs.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const meta = {
    model: PARSER_MODEL,
    promptVersion: PARSER_PROMPT_VERSION,
    effort,
    split,
    repeats,
    roundtrip,
    seconds: Math.round((Date.now() - t0) / 1000),
    tokensIn,
    tokensOut,
    costUsd: Number(cost.toFixed(4)),
    errors: rows.filter((r) => r.error).length,
    consistencyAcrossRepeats: consistency,
    roundtripConsistency: roundtripRate,
    summary,
  };
  writeFileSync(join(out, 'summary.json'), JSON.stringify(meta, null, 2) + '\n');
  writeFileSync(join(out, 'SUMMARY.md'), markdown(meta, first));
  console.log(
    `\npass ${summary.pass}/${summary.cases} (${pct(summary.passRate)}), field accuracy ${pct(summary.fieldAccuracy)}, ` +
      `false fills ${summary.falseFills} (${pct(summary.falseFillRate)}), cost $${cost.toFixed(2)} -> ${out}`
  );
}

const pct = (x: number | null) => (x === null ? '-' : `${(100 * x).toFixed(1)}%`);

function markdown(meta: Record<string, unknown> & { summary: ReturnType<typeof summarise> }, first: Row[]): string {
  const s = meta.summary;
  const lines = [
    `# Commitment parser eval: ${meta.split} split`,
    '',
    `Model \`${meta.model}\`, prompt \`${meta.promptVersion}\`, effort \`${meta.effort}\`, ${meta.repeats} repeat(s). ` +
      `Cost $${meta.costUsd} for ${meta.tokensIn} input / ${meta.tokensOut} output tokens, ${meta.seconds}s. Errors: ${meta.errors}.`,
    '',
    '| Metric | Value |',
    '|---|---|',
    `| Cases fully correct | ${s.pass}/${s.cases} (${pct(s.passRate)}, 95% CI ${pct(s.passCi[0])}-${pct(s.passCi[1])}) |`,
    `| All seven fields exact | ${pct(s.exactRate)} |`,
    `| Field accuracy | ${pct(s.fieldAccuracy)} |`,
    `| **False fills** (value invented for an unstated field) | **${s.falseFills} (${pct(s.falseFillRate)} of unstated fields)** |`,
    `| Missed a stated value | ${pct(s.missRate)} |`,
    `| Wrong value | ${pct(s.wrongValueRate)} |`,
    `| Ambiguity flagged and left empty | ${pct(s.ambiguityRecall)} |`,
    `| Cases with an ambiguity flag on a clear field | ${s.spuriousAmbiguityCases} |`,
    `| Unsupported statements handled correctly | ${pct(s.unsupportedAccuracy)} |`,
    `| Out-of-range values rejected by the bounds check | ${pct(s.boundsAccuracy)} |`,
    `| Same answer across repeats | ${pct(meta.consistencyAcrossRepeats as number | null)} |`,
    `| Round-trip consistent (render, re-parse, same values) | ${pct(meta.roundtripConsistency as number | null)} |`,
    '',
    '## By category',
    '',
    '| Category | Correct |',
    '|---|---|',
    ...Object.entries(s.byCategory).map(([k, v]) => `| ${k} | ${v.pass}/${v.cases} |`),
    '',
    '## Failures (for error analysis)',
    '',
  ];
  for (const r of first.filter((r) => !r.grade.pass)) {
    const got = view(r.result as ParseResult | null);
    const diffs = FIELDS.filter((f) => r.grade.fields[f] !== 'correct').map(
      (f) => `${f}: expected ${r.expected[f] ?? 'null'}, got ${got.raw[f]} (${r.grade.fields[f]})`
    );
    lines.push(`- **${r.id}** (${r.grade.category}): "${r.text}"`);
    if (r.error) lines.push(`  - error: ${r.error}`);
    diffs.forEach((d) => lines.push(`  - ${d}`));
    if (r.grade.ambiguityHits < r.grade.ambiguityExpected) lines.push(`  - ambiguity not flagged (flagged: ${got.ambiguousFields.join(', ') || 'none'})`);
    if (r.grade.unsupportedOk === false) lines.push(`  - unsupported: got ${got.unsupportedCount} item(s)`);
    if (r.grade.boundsOk === false) lines.push(`  - bounds check did not reject`);
  }
  return lines.join('\n') + '\n';
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
