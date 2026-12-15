import { supabase } from './supabase';
import type { AppState } from '../types';

type Row = Record<string, unknown>;
type IdRow = {
  id: string;
  local_id?: string;
  local_key?: string;
  provider_account_id?: string;
};

const SYNC_DEBOUNCE_MS = 1500;

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let pending: { userId: string; state: AppState } | null = null;

function warn(what: string, message: string) {
  console.warn(`PaceGuard backend ${what} failed: ${message}`);
}

export function cancelBackendSync(): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = null;
  pending = null;
}

export function scheduleBackendSync(
  userId: string | null,
  state: AppState
): void {
  if (!userId || !supabase) return;
  pending = { userId, state };
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    const next = pending;
    pending = null;
    syncTimer = null;
    if (next) void syncBackend(next.userId, next.state);
  }, SYNC_DEBOUNCE_MS);
}

async function deleteAllForUser(
  userId: string,
  table: string
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from(table).delete().eq('user_id', userId);
  if (error) warn(`clear ${table}`, error.message);
}

async function insertRows(
  table: string,
  rows: Row[],
  onConflict = 'user_id,local_id'
): Promise<IdRow[]> {
  if (!supabase || !rows.length) return [];
  const { data, error } = await supabase
    .from(table)
    .upsert(rows as never, { onConflict })
    .select('*');
  if (error) {
    warn(`upsert ${table}`, error.message);
    return [];
  }
  return (data ?? []) as IdRow[];
}

function rawEventId(raw: Row | undefined): string | null {
  if (!raw) return null;
  const value = raw.eventId;
  return typeof value === 'string' ? value : null;
}

export async function syncBackend(
  userId: string,
  state: AppState
): Promise<void> {
  if (!supabase) return;

  try {
    // Incremental, idempotent mirror. Existing rows are upserted by their
    // stable local keys; activity history is retained rather than replaced.
    const accounts = new Map<string, Row>();
    for (const trade of state.trades) {
      if (!accounts.has(trade.accountId)) {
        accounts.set(trade.accountId, {
          user_id: userId,
          provider: trade.source,
          provider_account_id: trade.accountId,
          account_type: trade.simulated || trade.provider === 'alpaca-paper' ? 'demo' : 'live',
          currency: trade.currency || state.profile.currency || 'USD',
          is_simulated:
            trade.simulated || trade.source === 'simulator' || trade.provider === 'alpaca-paper',
        });
      }
    }
    const insertedAccounts = await insertRows(
      'trading_accounts',
      [...accounts.values()],
      'user_id,provider,provider_account_id'
    );
    const accountIdByKey = new Map<string, string>();
    for (const row of insertedAccounts) {
      if (row.provider_account_id) {
        accountIdByKey.set(String(row.provider_account_id), row.id);
      }
    }
    const firstAccountId = insertedAccounts[0]?.id ?? null;

    const constitutions = state.constitutions
      .slice()
      .sort((a, b) =>
        a.status === b.status ? 0 : a.status === 'active' ? 1 : -1
      );
    const activeConstitution = constitutions.find(
      (constitution) => constitution.status === 'active'
    );
    if (activeConstitution) {
      const { error } = await supabase
        .from('constitutions')
        .update({ status: 'archived' } as never)
        .eq('user_id', userId)
        .eq('status', 'active')
        .neq('local_id', activeConstitution.id);
      if (error) warn('archive constitutions', error.message);
    }
    const insertedConstitutions = await insertRows(
      'constitutions',
      constitutions.map((c) => ({
        user_id: userId,
        local_id: c.id,
        name: c.name,
        intent: c.intent,
        version: c.version,
        status: c.status,
        commitments: c.commitments,
        activated_at: c.activatedAt,
        created_at: c.createdAt,
      }))
    );
    const constitutionIdByLocal = new Map<string, string>();
    for (const row of insertedConstitutions) {
      if (row.local_id) constitutionIdByLocal.set(row.local_id, row.id);
    }

    const ruleRows: Row[] = [];
    for (const constitution of constitutions) {
      const constitutionId = constitutionIdByLocal.get(constitution.id);
      if (!constitutionId) continue;
      for (const rule of constitution.rules) {
        ruleRows.push({
          user_id: userId,
          local_id: `${constitution.id}:${rule.id}`,
          constitution_id: constitutionId,
          rule_type: rule.type,
          config: rule.config,
          enabled: rule.enabled,
        });
      }
    }
    await insertRows('constitution_rules', ruleRows);

    const accountForSession = new Map<string, string>();
    for (const trade of state.trades) {
      if (!accountForSession.has(trade.sessionId)) {
        accountForSession.set(trade.sessionId, trade.accountId);
      }
    }
    const insertedSessions = await insertRows(
      'trading_sessions',
      state.sessions.map((session) => ({
        user_id: userId,
        local_id: session.id,
        account_id:
          accountIdByKey.get(accountForSession.get(session.id) ?? '') ??
          firstAccountId,
        source: session.source,
        started_at: session.startedAt,
        ended_at: session.endedAt,
        session_status: 'closed',
      }))
    );
    const sessionIdByLocal = new Map<string, string>();
    for (const row of insertedSessions) {
      if (row.local_id) sessionIdByLocal.set(row.local_id, row.id);
    }

    await insertRows(
      'trades',
      state.trades.map((trade) => ({
        user_id: userId,
        local_id: trade.id,
        account_id: accountIdByKey.get(trade.accountId) ?? null,
        session_id: sessionIdByLocal.get(trade.sessionId) ?? null,
        provider_contract_id: trade.providerContractId || '',
        stake: trade.stake,
        payout: trade.payout,
        profit: trade.profit,
        outcome: trade.outcome,
        currency: trade.currency,
        opened_at: trade.openedAt,
        closed_at: trade.closedAt || null,
        source: trade.source,
        simulated: trade.simulated,
        raw_event_id: rawEventId(trade.raw),
      }))
    );

    let baselineId: string | null = null;
    const baseline = state.analysis?.baseline;
    if (baseline) {
      const localKey = [
        baseline.featureVersion,
        baseline.windowStart ?? '',
        baseline.windowEnd ?? '',
        String(baseline.sampleCount),
      ].join(':');
      const insertedBaselines = await insertRows(
        'behavioural_baselines',
        [
          {
            user_id: userId,
            account_id: firstAccountId,
            local_key: localKey,
            window_start: baseline.windowStart,
            window_end: baseline.windowEnd,
            sample_count: baseline.sampleCount,
            feature_values: baseline,
            quality: baseline.quality,
            feature_version: baseline.featureVersion,
            computed_at: baseline.computedAt,
          },
        ],
        'user_id,local_key'
      );
      baselineId = insertedBaselines[0]?.id ?? null;
    }

    const eventIdByLocal = new Map<string, string>();
    const insertedEvents = await insertRows(
      'behavioural_events',
      state.events.map((event) => {
        const relatedTrade = event.relatedTradeIds?.length
          ? state.trades.find((t) => t.id === event.relatedTradeIds[0])
          : null;
        return {
          user_id: userId,
          local_id: event.id || event.dedupeKey,
          account_id: relatedTrade
            ? accountIdByKey.get(relatedTrade.accountId) ?? firstAccountId
            : firstAccountId,
          session_id: event.sessionId
            ? sessionIdByLocal.get(event.sessionId) ?? null
            : null,
          baseline_id: baselineId,
          constitution_id: event.constitutionId
            ? constitutionIdByLocal.get(event.constitutionId) ?? null
            : null,
          event_type: event.eventType,
          rule_id: event.ruleId,
          severity: event.severity,
          evidence: event.evidence,
          related_trade_ids: event.relatedTradeIds,
          confidence: event.confidence,
          data_quality: event.dataQuality,
          intervention_level: event.interventionLevel ?? null,
          message: event.message ?? null,
          kind: event.kind ?? 'risk',
          reflection: event.reflection ?? null,
          reflection_response: event.reflectionResponse ?? null,
          engine_version: event.engineVersion,
          rule_version: event.ruleVersion,
          constitution_version: event.constitutionVersion ?? null,
          cooldown_local_id: event.cooldownId ?? null,
          detected_at: event.detectedAt,
          acknowledged_at: event.acknowledgedAt ?? null,
          resolved_at: event.resolvedAt ?? null,
        };
      })
    );
    for (const row of insertedEvents) {
      if (row.local_id) eventIdByLocal.set(row.local_id, row.id);
    }

    await insertRows(
      'interventions',
      state.interventions.map((intervention) => ({
        user_id: userId,
        local_id: intervention.id,
        behavioural_event_id:
          eventIdByLocal.get(intervention.behaviouralEventId) ?? null,
        intervention_type: intervention.interventionType,
        status: intervention.status,
        message_key: intervention.messageKey,
        reflection: intervention.reflection,
        created_at: intervention.createdAt,
        acknowledged_at: intervention.acknowledgedAt,
        completed_at: null,
      }))
    );

    await insertRows(
      'cooldowns',
      state.cooldowns.map((cooldown) => ({
        user_id: userId,
        local_id: cooldown.id,
        session_id: cooldown.sessionId
          ? sessionIdByLocal.get(cooldown.sessionId) ?? null
          : null,
        event_id: cooldown.eventId
          ? eventIdByLocal.get(cooldown.eventId) ?? null
          : null,
        started_at: cooldown.startedAt,
        ends_at: cooldown.endsAt,
        minutes: cooldown.minutes,
        reason: cooldown.reason,
        status: cooldown.status,
        completed_at: cooldown.completedAt ?? null,
      }))
    );

    await insertRows(
      'notifications',
      state.notifications.map((notification) => ({
        user_id: userId,
        local_id: notification.id,
        title: notification.title,
        body: notification.body,
        read_at: notification.readAt,
        created_at: notification.createdAt,
      }))
    );

    const metrics = new Map<
      string,
      { accountKey: string; date: string; pnl: number; count: number }
    >();
    for (const trade of state.trades) {
      const date = trade.openedAt.slice(0, 10);
      const key = `${trade.accountId}|${date}`;
      const current = metrics.get(key) ?? {
        accountKey: trade.accountId,
        date,
        pnl: 0,
        count: 0,
      };
      current.pnl += Number(trade.profit) || 0;
      current.count += 1;
      metrics.set(key, current);
    }
    const summary = state.analysis?.summary;
    const adherenceSummary = summary
      ? {
          behaviouralState: summary.behaviouralState,
          adherenceRate: summary.adherenceRate,
          triggeredCount: summary.triggeredCount,
          evaluatedCount: summary.evaluatedCount,
        }
      : null;
    await insertRows(
      'daily_metrics',
      [...metrics.values()]
        .filter((metric) => accountIdByKey.has(metric.accountKey))
        .map((metric) => ({
          user_id: userId,
          account_id: accountIdByKey.get(metric.accountKey),
          metric_date: metric.date,
          pnl: Math.round(metric.pnl * 100) / 100,
          trade_count: metric.count,
          adherence_summary: adherenceSummary,
        })),
      'user_id,account_id,metric_date'
    );
  } catch (error) {
    warn('normalized sync', error instanceof Error ? error.message : String(error));
  }
}

export async function clearBackend(userId: string | null): Promise<void> {
  if (!userId || !supabase) return;
  for (const table of [
    'interventions',
    'cooldowns',
    'behavioural_events',
    'behavioural_baselines',
    'daily_metrics',
    'notifications',
    'trades',
    'trading_sessions',
    'constitution_rules',
    'constitutions',
    'trading_accounts',
  ]) {
    await deleteAllForUser(userId, table);
  }
}

export async function logAudit(
  userId: string | null,
  action: string,
  entity: string,
  entityId?: string | null,
  metadata: Row = {}
): Promise<void> {
  if (!userId || !supabase) return;
  const { error } = await supabase.from('audit_logs').insert({
    user_id: userId,
    action,
    entity,
    entity_id: entityId ?? null,
    metadata,
  } as never);
  if (error) warn('audit log', error.message);
}
