import { readFileSync } from 'node:fs';

/** Deterministic grading for the commitment parser eval. No LLM judge. */

export const FIELDS = [
  'maxStake',
  'dailyLossLimit',
  'maxTradesPerHour',
  'lossStreak',
  'stakeRatio',
  'minReentrySeconds',
  'maxSessionMinutes',
] as const;
export type Field = (typeof FIELDS)[number];
export type Values = Record<Field, number | null>;

export interface EvalCase {
  id: string;
  category: string;
  text: string;
  expected: Partial<Record<Field, number>>;
  /** Fields the parser should leave null and flag as ambiguous. */
  ambiguous: Field[];
  /** true: must report something unsupported; false: must report nothing; null: not graded. */
  unsupported: boolean | null;
  /** Fields the deterministic bounds check must reject. */
  rejected?: Field[];
}

export interface ParserView {
  /** The model's translation before the bounds check. */
  raw: Values;
  /** What would be proposed to the trader, after the bounds check. */
  proposal: Values;
  ambiguousFields: (Field | null)[];
  unsupportedCount: number;
  rejectedFields: Field[];
}

export type FieldOutcome = 'correct' | 'false_fill' | 'miss' | 'wrong_value';

export interface CaseGrade {
  id: string;
  category: string;
  split: 'dev' | 'test';
  exact: boolean;
  fields: Record<Field, FieldOutcome>;
  ambiguityHits: number;
  ambiguityExpected: number;
  spuriousAmbiguity: number;
  unsupportedOk: boolean | null;
  boundsOk: boolean | null;
  pass: boolean;
}

export function splitOf(id: string): 'dev' | 'test' {
  const n = Number(id.replace(/\D/g, ''));
  return n % 5 === 0 || n % 5 === 2 ? 'dev' : 'test';
}

export function loadCases(path: string): EvalCase[] {
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as EvalCase);
}

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

export function gradeCase(c: EvalCase, v: ParserView): CaseGrade {
  const fields = {} as Record<Field, FieldOutcome>;
  for (const f of FIELDS) {
    const want = c.expected[f] ?? null;
    const got = v.raw[f];
    if (want === null) fields[f] = got === null ? 'correct' : 'false_fill';
    else if (got === null) fields[f] = 'miss';
    else fields[f] = same(got, want) ? 'correct' : 'wrong_value';
  }
  const exact = FIELDS.every((f) => fields[f] === 'correct');
  const ambiguityHits = c.ambiguous.filter(
    (f) => v.ambiguousFields.includes(f) && v.raw[f] === null
  ).length;
  const spuriousAmbiguity = v.ambiguousFields.filter(
    (f) => f !== null && c.expected[f] !== undefined
  ).length;
  const unsupportedOk =
    c.unsupported === null ? null : c.unsupported ? v.unsupportedCount > 0 : v.unsupportedCount === 0;
  const boundsOk = c.rejected
    ? c.rejected.every((f) => v.rejectedFields.includes(f) && v.proposal[f] === null)
    : null;
  const pass =
    exact &&
    ambiguityHits === c.ambiguous.length &&
    unsupportedOk !== false &&
    boundsOk !== false;
  return {
    id: c.id,
    category: c.category,
    split: splitOf(c.id),
    exact,
    fields,
    ambiguityHits,
    ambiguityExpected: c.ambiguous.length,
    spuriousAmbiguity,
    unsupportedOk,
    boundsOk,
    pass,
  };
}

export function wilson(k: number, n: number, z = 1.96): [number, number] {
  if (!n) return [0, 0];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

export interface Summary {
  cases: number;
  pass: number;
  passRate: number;
  passCi: [number, number];
  exactRate: number;
  fieldAccuracy: number;
  /** Values invented for fields the trader never stated: the safety metric. */
  falseFillRate: number;
  falseFills: number;
  missRate: number;
  wrongValueRate: number;
  ambiguityRecall: number | null;
  spuriousAmbiguityCases: number;
  unsupportedAccuracy: number | null;
  boundsAccuracy: number | null;
  byCategory: Record<string, { cases: number; pass: number }>;
}

export function summarise(grades: CaseGrade[], cases: EvalCase[]): Summary {
  const byId = new Map(cases.map((c) => [c.id, c]));
  let fieldsTotal = 0, correct = 0, falseFill = 0, nullExpected = 0, miss = 0, wrong = 0, valueExpected = 0;
  let ambHit = 0, ambExp = 0, unsOk = 0, unsN = 0, bOk = 0, bN = 0, spurious = 0;
  const byCategory: Summary['byCategory'] = {};
  for (const g of grades) {
    const c = byId.get(g.id)!;
    for (const f of FIELDS) {
      fieldsTotal += 1;
      const o = g.fields[f];
      if (o === 'correct') correct += 1;
      if (c.expected[f] === undefined) {
        nullExpected += 1;
        if (o === 'false_fill') falseFill += 1;
      } else {
        valueExpected += 1;
        if (o === 'miss') miss += 1;
        if (o === 'wrong_value') wrong += 1;
      }
    }
    ambHit += g.ambiguityHits;
    ambExp += g.ambiguityExpected;
    if (g.spuriousAmbiguity > 0) spurious += 1;
    if (g.unsupportedOk !== null) {
      unsN += 1;
      if (g.unsupportedOk) unsOk += 1;
    }
    if (g.boundsOk !== null) {
      bN += 1;
      if (g.boundsOk) bOk += 1;
    }
    byCategory[g.category] ??= { cases: 0, pass: 0 };
    byCategory[g.category].cases += 1;
    if (g.pass) byCategory[g.category].pass += 1;
  }
  const pass = grades.filter((g) => g.pass).length;
  return {
    cases: grades.length,
    pass,
    passRate: pass / Math.max(grades.length, 1),
    passCi: wilson(pass, grades.length),
    exactRate: grades.filter((g) => g.exact).length / Math.max(grades.length, 1),
    fieldAccuracy: correct / Math.max(fieldsTotal, 1),
    falseFillRate: falseFill / Math.max(nullExpected, 1),
    falseFills: falseFill,
    missRate: miss / Math.max(valueExpected, 1),
    wrongValueRate: wrong / Math.max(valueExpected, 1),
    ambiguityRecall: ambExp ? ambHit / ambExp : null,
    spuriousAmbiguityCases: spurious,
    unsupportedAccuracy: unsN ? unsOk / unsN : null,
    boundsAccuracy: bN ? bOk / bN : null,
    byCategory,
  };
}
