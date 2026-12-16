import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIELDS, gradeCase, loadCases, splitOf, summarise, type EvalCase, type ParserView, type Values } from '../research/llm/grade';

const none = Object.fromEntries(FIELDS.map((f) => [f, null])) as Values;
const view = (raw: Partial<Values>, extra: Partial<ParserView> = {}): ParserView => ({
  raw: { ...none, ...raw },
  proposal: { ...none, ...raw },
  ambiguousFields: [],
  unsupportedCount: 0,
  rejectedFields: [],
  ...extra,
});
const base: EvalCase = { id: 'c001', category: 'single', text: '', expected: { maxStake: 5 }, ambiguous: [], unsupported: false };

describe('commitment parser grader', () => {
  it('passes an exact translation', () => {
    expect(gradeCase(base, view({ maxStake: 5 })).pass).toBe(true);
  });

  it('separates false fills, misses and wrong values', () => {
    const g = gradeCase(base, view({ maxStake: 4, lossStreak: 3 }));
    expect(g.fields.maxStake).toBe('wrong_value');
    expect(g.fields.lossStreak).toBe('false_fill');
    expect(gradeCase(base, view({})).fields.maxStake).toBe('miss');
  });

  it('counts an ambiguity only when the field is flagged and left empty', () => {
    const c: EvalCase = { ...base, expected: {}, ambiguous: ['lossStreak'], unsupported: null };
    expect(gradeCase(c, view({}, { ambiguousFields: ['lossStreak'] })).pass).toBe(true);
    expect(gradeCase(c, view({ lossStreak: 3 }, { ambiguousFields: ['lossStreak'] })).pass).toBe(false);
    expect(gradeCase(c, view({})).pass).toBe(false);
  });

  it('grades unsupported both ways and skips it when null', () => {
    expect(gradeCase({ ...base, unsupported: true }, view({ maxStake: 5 })).pass).toBe(false);
    expect(gradeCase(base, view({ maxStake: 5 }, { unsupportedCount: 1 })).pass).toBe(false);
    expect(gradeCase({ ...base, unsupported: null }, view({ maxStake: 5 }, { unsupportedCount: 1 })).pass).toBe(true);
  });

  it('requires the bounds check to withhold an out-of-range value', () => {
    const c: EvalCase = { ...base, expected: { maxTradesPerHour: 5000 }, rejected: ['maxTradesPerHour'] };
    const ok = view({ maxTradesPerHour: 5000 }, { proposal: none, rejectedFields: ['maxTradesPerHour'] });
    expect(gradeCase(c, ok).pass).toBe(true);
    expect(gradeCase(c, view({ maxTradesPerHour: 5000 })).pass).toBe(false);
  });

  it('reports the false-fill rate over unstated fields only', () => {
    const s = summarise([gradeCase(base, view({ maxStake: 5, lossStreak: 3 }))], [base]);
    expect(s.falseFills).toBe(1);
    expect(s.falseFillRate).toBeCloseTo(1 / 6);
  });
});

describe('commitment parser gold set', () => {
  const cases = loadCases(join(__dirname, '..', 'research', 'llm', 'cases.jsonl'));

  it('is well formed', () => {
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    for (const c of cases) {
      expect(c.text.trim().length).toBeGreaterThan(0);
      for (const k of Object.keys(c.expected)) expect(FIELDS).toContain(k);
      for (const f of c.ambiguous) expect(c.expected[f]).toBeUndefined();
      for (const f of c.rejected ?? []) expect(c.expected[f]).toBeDefined();
    }
  });

  it('keeps a held-out test split larger than the dev split', () => {
    const dev = cases.filter((c) => splitOf(c.id) === 'dev').length;
    expect(dev).toBeGreaterThan(30);
    expect(cases.length - dev).toBeGreaterThan(dev);
  });
});
