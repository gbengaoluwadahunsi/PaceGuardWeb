import type {
  AppState,
  BehaviouralEvent,
  Commitments,
  Constitution,
  Rule,
  Trade,
} from '../types';
import { ENGINE_VERSION, FEATURE_VERSION, RULE_VERSION } from '../engine';

export const AUDIT_REPORT_VERSION = 'audit-report-v1';

export interface AuditTrade {
  id: string;
  sessionId: string;
  accountId: string;
  provider: string;
  providerContractId: string;
  source: string;
  currency: string;
  stake: number;
  payout: number;
  profit: number;
  outcome: string;
  openedAt: string;
  closedAt: string;
  receivedAt: string;
  simulated: boolean;
}

export interface AuditEvent {
  id: string | null;
  dedupeKey: string;
  ruleId: string;
  eventType: string;
  kind: string;
  title: string | null;
  message: string | null;
  severity: string;
  interventionLevel: string | null;
  confidence: string;
  dataQuality: string;
  detectedAt: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  reflectionResponse: string | null;
  evidence: BehaviouralEvent['evidence'];
  relatedTradeIds: string[];
  engineVersion: string;
  ruleVersion: string;
  constitutionId: string | null;
  constitutionVersion: number | null;
  simulated: boolean;
}

export interface AuditSession {
  id: string;
  source: string;
  startedAt: string;
  endedAt: string;
  tradeCount: number;
  netProfit: number;
  currency: string;
  simulated: boolean;
  eventCount: number;
  flaggedRules: string[];
}

export interface AuditReportBody {
  reportVersion: string;
  product: string;
  generatedAt: string;
  purpose: string;
  dataClassification: {
    label: string;
    containsSimulated: boolean;
    containsDemo: boolean;
    note: string;
  };
  account: {
    provider: string;
    accountId: string;
    currency: string;
    isVirtual: boolean;
    lastSyncedAt: string | null;
  } | null;
  engine: {
    engineVersion: string;
    featureVersion: string;
    ruleVersion: string;
  };
  validation: {
    dataSources: string;
    realMoneyAccepted: boolean;
    benchmark: string;
    demoCaseStudy: string;
  };
  constitution: {
    active: ConstitutionSummary | null;
    history: ConstitutionSummary[];
  };
  summary: {
    behaviouralState: string;
    breachCount: number;
    triggeredCount: number;
    evaluatedCount: number;
    adherenceRate: number | null;
    sessionId: string | null;
    evaluatedAt: string | null;
    currency: string;
  } | null;
  sessions: AuditSession[];
  events: AuditEvent[];
  trades: AuditTrade[];
  limitations: string[];
}

export interface ConstitutionSummary {
  id: string;
  name: string;
  version: number;
  status: string;
  intent: string;
  commitments: Commitments;
  rules: Rule[];
  activatedAt: string;
  createdAt: string;
}

export interface AuditReport extends AuditReportBody {
  integrity: {
    algorithm: 'SHA-256';
    canonicalisation: string;
    digest: string;
  };
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const obj = value as Record<string, unknown>;
  return (
    '{' +
    Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k]))
      .join(',') +
    '}'
  );
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function moneySum(values: number[]): number {
  const cents = values.reduce((a, v) => a + Math.round((Number(v) || 0) * 100), 0);
  return cents / 100;
}

function constitutive(c: Constitution): ConstitutionSummary {
  return {
    id: c.id,
    name: c.name,
    version: c.version,
    status: c.status,
    intent: c.intent,
    commitments: c.commitments,
    rules: c.rules,
    activatedAt: c.activatedAt,
    createdAt: c.createdAt,
  };
}

export function buildAuditReport(
  state: AppState,
  opts: { generatedAt?: string } = {}
): AuditReportBody {
  const generatedAt = opts.generatedAt ?? new Date().toISOString();
  const trades = state.trades.slice().sort((a, b) => {
    return Date.parse(a.openedAt) - Date.parse(b.openedAt);
  });
  const tradeById = new Map<string, Trade>();
  for (const t of trades) tradeById.set(t.id, t);

  const sessionsById = new Map<string, Trade[]>();
  for (const t of trades) {
    const list = sessionsById.get(t.sessionId) ?? [];
    list.push(t);
    sessionsById.set(t.sessionId, list);
  }
  const sessionSimulated = new Map<string, boolean>();
  for (const [id, list] of sessionsById) {
    sessionSimulated.set(
      id,
      list.length > 0 && list.every((t) => t.simulated || t.source === 'simulator')
    );
  }

  const active =
    state.constitutions.find((c) => c.id === state.activeConstitutionId) ?? null;
  const history = state.constitutions
    .slice()
    .sort((a, b) => b.version - a.version)
    .map(constitutive);

  const events: AuditEvent[] = state.events
    .slice()
    .sort((a, b) => {
      return Date.parse(a.detectedAt || '') - Date.parse(b.detectedAt || '');
    })
    .map((e) => {
      const related = (e.relatedTradeIds || [])
        .map((id) => tradeById.get(id))
        .filter((t): t is Trade => Boolean(t));
      const simulated = related.length
        ? related.every((t) => t.simulated || t.source === 'simulator')
        : sessionSimulated.get(e.sessionId || '') ?? false;
      return {
        id: e.id,
        dedupeKey: e.dedupeKey,
        ruleId: e.ruleId,
        eventType: e.eventType,
        kind: e.kind ?? 'risk',
        title: e.title ?? null,
        message: e.message ?? null,
        severity: e.severity,
        interventionLevel: e.interventionLevel ?? null,
        confidence: e.confidence,
        dataQuality: e.dataQuality,
        detectedAt: e.detectedAt,
        acknowledgedAt: e.acknowledgedAt ?? null,
        resolvedAt: e.resolvedAt ?? null,
        reflectionResponse: e.reflectionResponse ?? null,
        evidence: e.evidence,
        relatedTradeIds: e.relatedTradeIds || [],
        engineVersion: e.engineVersion,
        ruleVersion: e.ruleVersion,
        constitutionId: e.constitutionId ?? null,
        constitutionVersion: e.constitutionVersion ?? null,
        simulated,
      };
    });

  const sessions: AuditSession[] = [...sessionsById.entries()]
    .map(([id, list]) => {
      const sessionEvents = state.events.filter((e) => e.sessionId === id);
      const flaggedRules = Array.from(
        new Set(
          sessionEvents
            .filter((e) => e.kind !== 'trend' && e.kind !== 'positive')
            .map((e) => e.ruleId)
        )
      ).sort();
      const sessionMeta = state.sessions.find((s) => s.id === id);
      const first = list[0];
      const last = list[list.length - 1];
      return {
        id,
        source: sessionMeta?.source ?? first?.source ?? 'unknown',
        startedAt: sessionMeta?.startedAt ?? first?.openedAt ?? '',
        endedAt: sessionMeta?.endedAt ?? last?.closedAt ?? last?.openedAt ?? '',
        tradeCount: list.length,
        netProfit: moneySum(list.map((t) => t.profit)),
        currency: first?.currency || state.profile.currency || 'USD',
        simulated: list.every((t) => t.simulated || t.source === 'simulator'),
        eventCount: sessionEvents.length,
        flaggedRules,
      };
    })
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

  const auditTrades: AuditTrade[] = trades.map((t) => ({
    id: t.id,
    sessionId: t.sessionId,
    accountId: t.accountId,
    provider: t.provider,
    providerContractId: t.providerContractId,
    source: t.source,
    currency: t.currency,
    stake: t.stake,
    payout: t.payout,
    profit: t.profit,
    outcome: t.outcome,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    receivedAt: t.receivedAt,
    simulated: t.simulated || t.source === 'simulator',
  }));

  const containsSimulated = auditTrades.some((t) => t.simulated);
  const containsDemo = auditTrades.some((t) => !t.simulated);
  const classificationLabel =
    containsSimulated && containsDemo
      ? 'MIXED: SIMULATED AND DEMO DATA'
      : containsSimulated
        ? 'SIMULATED DATA'
        : containsDemo
          ? 'DERIV DEMO / PAPER DATA (NOT REAL MONEY)'
          : 'NO TRADING DATA';

  const deriv = state.deriv ?? null;
  const analysis = state.analysis;

  return {
    reportVersion: AUDIT_REPORT_VERSION,
    product: 'PaceGuard',
    generatedAt,
    purpose:
      'Read-only audit trail of a trader-authored Trading Constitution and the observable trades compared against it. PaceGuard never places, blocks, delays or recommends a trade.',
    dataClassification: {
      label: classificationLabel,
      containsSimulated,
      containsDemo,
      note: 'Every trade and event carries a simulated flag. Real-money accounts are rejected by design.',
    },
    account: deriv
      ? {
          provider: deriv.platform === 'mt5' ? 'Deriv MT5 Demo' : 'Deriv Demo',
          accountId: deriv.accountId,
          currency: deriv.currency,
          isVirtual: deriv.isVirtual,
          lastSyncedAt: deriv.lastSyncedAt ?? null,
        }
      : null,
    engine: {
      engineVersion: analysis?.engineVersion ?? ENGINE_VERSION,
      featureVersion: FEATURE_VERSION,
      ruleVersion: RULE_VERSION,
    },
    validation: {
      dataSources: 'Synthetic simulated data only in the demo app; simulated data is labelled everywhere.',
      realMoneyAccepted: false,
      benchmark:
        'Rule detection is evaluated on a SIMULATED latent-state benchmark (research/SPEC.md).',
      demoCaseStudy:
        'Real-data validation runs on Deriv Demo exports and grows with each exported demo account; real-money behaviour is untested by design.',
    },
    constitution: {
      active: active ? constitutive(active) : null,
      history,
    },
    summary: analysis
      ? {
          behaviouralState: analysis.summary.behaviouralState,
          breachCount: analysis.summary.breachCount,
          triggeredCount: analysis.summary.triggeredCount,
          evaluatedCount: analysis.summary.evaluatedCount,
          adherenceRate: analysis.summary.adherenceRate,
          sessionId: analysis.context.sessionId,
          evaluatedAt: analysis.context.now,
          currency: analysis.context.currency,
        }
      : null,
    sessions,
    events,
    trades: auditTrades,
    limitations: [
      'PaceGuard describes observable rule crossings; it does not infer emotion, diagnose a condition, or predict markets or losses.',
      'The benchmark uses simulated traders; the Demo-account validation is limited to the exported Deriv Demo data.',
      'Real-money trading is untested and out of scope by design; real-money accounts are rejected.',
      'Simulated data must not be presented as real trading activity.',
    ],
  };
}

export async function sealAuditReport(
  state: AppState,
  opts: { generatedAt?: string } = {}
): Promise<AuditReport> {
  const body = buildAuditReport(state, opts);
  const digest = await sha256Hex(canonicalJson(body));
  return {
    ...body,
    integrity: {
      algorithm: 'SHA-256',
      canonicalisation: 'JSON with sorted object keys, UTF-8',
      digest,
    },
  };
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export function auditEventsCsv(report: AuditReportBody): string {
  const header = [
    'event_id',
    'detected_at',
    'rule_id',
    'rule_version',
    'engine_version',
    'constitution_version',
    'severity',
    'confidence',
    'data_quality',
    'metric',
    'observed_value',
    'comparison_value',
    'unit',
    'explanation',
    'related_trade_ids',
    'simulated',
  ];
  const rows: string[] = [header.join(',')];
  for (const event of report.events) {
    const evidence = event.evidence.length
      ? event.evidence
      : [
          {
            metric: '',
            observedValue: '',
            comparisonValue: '',
            unit: '',
            explanation: '',
          },
        ];
    for (const item of evidence) {
      rows.push(
        [
          event.id ?? event.dedupeKey,
          event.detectedAt ?? '',
          event.ruleId,
          event.ruleVersion,
          event.engineVersion,
          event.constitutionVersion ?? '',
          event.severity,
          event.confidence,
          event.dataQuality,
          item.metric,
          item.observedValue ?? '',
          item.comparisonValue ?? '',
          item.unit ?? '',
          item.explanation ?? '',
          event.relatedTradeIds.join(';'),
          event.simulated,
        ]
          .map(csvCell)
          .join(',')
      );
    }
  }
  return rows.join('\n') + '\n';
}
