import { describe, expect, it } from 'vitest';
import { analyze } from '../src/sdk/engine';
import { buildRules, DEFAULT_COMMITMENTS } from '../src/sdk/data/constitution';
import { generate, SEED } from '../src/sdk/simulator';
import { sealAuditReport } from '../src/sdk/lib/auditReport';
import { buildAuditReportPdf } from '../src/sdk/lib/auditPdf';
import type { AppState, Constitution } from '../src/sdk/types';

const BASE_TIME = Date.parse('2026-12-18T09:00:00.000Z');

function makeState(): AppState {
  const scenario = generate('escalation', { seed: SEED, baseTime: BASE_TIME });
  const trades = [...scenario.history, ...scenario.current].sort(
    (a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt)
  );
  const active: Constitution = {
    id: 'const-1',
    name: 'Test Constitution',
    version: 1,
    status: 'active',
    intent: 'Stay within my limits.',
    commitments: DEFAULT_COMMITMENTS,
    rules: buildRules(DEFAULT_COMMITMENTS),
    activatedAt: new Date(BASE_TIME).toISOString(),
    createdAt: new Date(BASE_TIME).toISOString(),
  };
  const result = analyze({
    trades,
    constitution: { rules: active.rules },
    sessionId: scenario.meta.currentSessionId,
    currency: 'USD',
    timezone: 'UTC',
    now: trades[trades.length - 1].openedAt,
    minSample: 20,
  });
  return {
    version: 1,
    profile: {
      name: 'Test',
      timezone: 'UTC',
      onboarded: true,
      consentAt: new Date(BASE_TIME).toISOString(),
      currency: 'USD',
    },
    constitutions: [active],
    activeConstitutionId: active.id,
    trades,
    sessions: [],
    events: result.events.map((e, i) => ({
      ...e,
      id: `evt-${i + 1}`,
      constitutionId: active.id,
      constitutionVersion: active.version,
    })),
    simulator: { seed: SEED, scenario: 'escalation', lastRun: null },
    deriv: null,
    analysis: {
      engineVersion: result.engineVersion,
      baseline: result.baseline,
      features: result.features,
      evaluations: result.evaluations,
      summary: result.summary,
      context: result.context,
    },
    meta: {
      createdAt: new Date(BASE_TIME).toISOString(),
      updatedAt: new Date(BASE_TIME).toISOString(),
    },
  };
}

describe('broker audit report PDF', () => {
  it('renders a valid multi-page PDF containing the sealed evidence and labels', async () => {
    const report = await sealAuditReport(makeState(), {
      generatedAt: '2026-12-18T10:00:00.000Z',
    });
    const bytes = buildAuditReportPdf(report);
    const text = Buffer.from(bytes).toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('PaceGuard - Broker Audit Report');
    expect(text).toContain('SIMULATED DATA');
    expect(text).toContain('Flagged events and evidence');
    expect(text).toContain('daily_loss_limit');
    expect(text).toContain(report.integrity.digest);
    expect(text).toContain('/Type /Pages');
    expect(text).toMatch(/\/Count \d+/);
  });

  it('produces identical bytes for identical report input', async () => {
    const state = makeState();
    const a = await sealAuditReport(state, { generatedAt: '2026-12-18T10:00:00.000Z' });
    const b = await sealAuditReport(makeState(), { generatedAt: '2026-12-18T10:00:00.000Z' });
    expect(Array.from(buildAuditReportPdf(a))).toEqual(Array.from(buildAuditReportPdf(b)));
  });
});
