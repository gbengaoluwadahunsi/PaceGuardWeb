import { create } from 'zustand';
import { storage as AsyncStorage } from '../lib/storage';
import { analyze, DEFAULT_MIN_SAMPLE } from '../engine';
import { generate, SEED } from '../simulator';
import { supabase } from '../lib/supabase';
import {
  cancelBackendSync,
  clearBackend,
  logAudit,
  scheduleBackendSync,
} from '../lib/backend';
import { buildRules, DEFAULT_COMMITMENTS } from '../data/constitution';
import { defaultTimezone, nowIso, uid } from '../lib/format';
import { constitutionDraftSchema } from '../lib/validation';
import { startRealtime, stopRealtime } from '../lib/realtime';
import type {
  AppState,
  BehaviouralEvent,
  Commitments,
  Constitution,
  Cooldown,
  DerivConnectionState,
  Intervention,
  Profile,
  Session,
  SimulatedScenario,
  Trade,
} from '../types';
import {
  clearDerivToken,
  loadDerivCredentials,
  startDerivDemoStream,
} from '../lib/deriv';
import { mergeDerivTrades } from '../lib/derivMerge';
import { goTo, sendDesktopNotification } from '../lib/desktopNotify';
import { startAlpacaPaperStream } from '../lib/alpaca';

const KEY = 'paceguard:v1';

let derivStreamStop: (() => void) | null = null;
let derivStreamAccount: string | null = null;
let alpacaStreamStop: (() => void) | null = null;

function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

function blankState(): AppState {
  return {
    version: 1,
    profile: {
      name: '',
      timezone: defaultTimezone(),
      onboarded: false,
      consentAt: null,
      currency: 'USD',
    },
    constitutions: [],
    activeConstitutionId: null,
    trades: [],
    sessions: [],
    events: [],
    interventions: [],
    cooldowns: [],
    notifications: [],
    simulator: { seed: SEED, scenario: null, lastRun: null },
    analysis: null,
    settings: { notifications: true },
    meta: { createdAt: nowIso(), updatedAt: nowIso() },
  };
}

function hydrate(parsed: Partial<AppState>): AppState {
  const base = blankState();
  return {
    ...base,
    ...parsed,
    profile: { ...base.profile, ...(parsed.profile || {}) },
    settings: { ...base.settings, ...(parsed.settings || {}) },
    notifications: parsed.notifications ?? base.notifications,
    simulator: { ...base.simulator, ...(parsed.simulator || {}) },
    meta: { ...base.meta, ...(parsed.meta || {}) },
  };
}

async function loadLocal(): Promise<AppState | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (parsed && parsed.version === 1) return hydrate(parsed);
  } catch {
    // ignore corrupt storage
  }
  return null;
}

async function persist(state: AppState, userId: string | null): Promise<void> {
  try {
    if (userId && supabase) {
      const { error } = await supabase
        .from('paceguard_state')
        .upsert(
          { user_id: userId, state, updated_at: nowIso() },
          { onConflict: 'user_id' }
        );
      if (error) {
        console.warn('PaceGuard sync failed:', error.message);
      }
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(state));
    scheduleBackendSync(userId, state);
  } catch (e) {
    console.warn('PaceGuard persist failed:', e);
  }
}

export function deriveSessions(trades: Trade[]): Session[] {
  const map: Record<string, Session> = {};
  for (const t of trades) {
    if (!t.sessionId) continue;
    let s = map[t.sessionId];
    if (!s) {
      s = map[t.sessionId] = {
        id: t.sessionId,
        startedAt: t.openedAt,
        endedAt: t.openedAt,
        source: t.source,
        count: 0,
      };
    }
    if (new Date(t.openedAt) < new Date(s.startedAt)) s.startedAt = t.openedAt;
    if (new Date(t.closedAt || t.openedAt) > new Date(s.endedAt)) {
      s.endedAt = t.closedAt || t.openedAt;
    }
    s.count += 1;
  }
  return Object.keys(map)
    .map((k) => map[k])
    .sort(
      (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
    );
}

export function getActiveConstitution(s: AppState): Constitution | null {
  if (!s.activeConstitutionId) return null;
  return s.constitutions.find((c) => c.id === s.activeConstitutionId) ?? null;
}

export function getConstitutionById(
  s: AppState,
  id: string
): Constitution | null {
  return s.constitutions.find((c) => c.id === id) ?? null;
}

export function getLatestSessionId(s: AppState): string | null {
  const sessions = s.sessions
    .slice()
    .sort((a, b) => new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime());
  return sessions.length ? sessions[0].id : null;
}

export function getSessionTrades(s: AppState, sessionId: string): Trade[] {
  return s.trades.filter((t) => t.sessionId === sessionId);
}

export function getTradeById(s: AppState, id: string): Trade | null {
  return s.trades.find((t) => t.id === id) ?? null;
}

export function getEventById(s: AppState, id: string): BehaviouralEvent | null {
  return s.events.find((e) => e.id === id) ?? null;
}

export function getEventsForTrade(
  s: AppState,
  tradeId: string
): BehaviouralEvent[] {
  return s.events.filter((e) => (e.relatedTradeIds || []).includes(tradeId));
}

export function getActiveCooldown(s: AppState): Cooldown | null {
  const now = Date.now();
  return (
    s.cooldowns.find(
      (c) => c.status === 'active' && new Date(c.endsAt).getTime() > now
    ) ?? null
  );
}

export function getLatestCooldown(s: AppState): Cooldown | null {
  return (
    s.cooldowns
      .slice()
      .sort(
        (a, b) =>
          new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      )[0] ?? null
  );
}

function mergeEvents(
  s: AppState,
  candidates: BehaviouralEvent[],
  active: Constitution | null
): void {
  const byKey: Record<string, BehaviouralEvent> = {};
  for (const e of s.events) {
    if (e.dedupeKey) byKey[e.dedupeKey] = e;
  }
  const createdRisk: BehaviouralEvent[] = [];
  for (const c of candidates) {
    const existing = byKey[c.dedupeKey];
    if (existing) {
      existing.title = c.title;
      existing.severity = c.severity;
      existing.message = c.message;
      existing.reflection = c.reflection;
      existing.evidence = c.evidence;
      existing.relatedTradeIds = c.relatedTradeIds;
      existing.confidence = c.confidence;
      existing.dataQuality = c.dataQuality;
      existing.interventionLevel = c.interventionLevel;
      existing.kind = c.kind;
    } else {
      c.id = uid('evt');
      c.acknowledgedAt = null;
      c.resolvedAt = null;
      c.constitutionId = active ? active.id : null;
      c.constitutionVersion = active ? active.version : null;
      s.events.push(c);
      s.notifications.push({
        id: uid('ntf'),
        title: c.title || c.ruleId,
        body: c.message || 'A behavioural event was detected.',
        eventId: c.id,
        readAt: null,
        createdAt: nowIso(),
      });
      if (c.kind !== 'positive') createdRisk.push(c);
      byKey[c.dedupeKey] = c;
    }
  }
  if (createdRisk.length && s.settings.notifications) {
    const first = createdRisk[0];
    const title =
      createdRisk.length === 1
        ? `PaceGuard · ${first.title || first.ruleId}`
        : `PaceGuard · ${createdRisk.length} guardrails triggered`;
    const body =
      createdRisk.length === 1
        ? first.message || 'Review your PaceGuard evidence.'
        : `${first.title || first.ruleId} and ${createdRisk.length - 1} more. Tap to review.`;
    sendDesktopNotification({
      title,
      body,
      tag: `paceguard-sync-${first.dedupeKey}`,
      onClick: () => goTo(`/event/${first.id}`),
    });
  }
  s.events.sort(
    (a, b) =>
      new Date(b.detectedAt || 0).getTime() -
      new Date(a.detectedAt || 0).getTime()
  );
}

function reanalyzeState(s: AppState): void {
  if (!s.trades.length) {
    s.analysis = null;
    return;
  }
  const active = getActiveConstitution(s);
  const sessionId = getLatestSessionId(s);
  const latest = s.trades
    .slice()
    .sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime())[0];
  const result = analyze({
    trades: s.trades,
    constitution: active || { rules: [] },
    sessionId,
    currency: s.profile.currency || 'USD',
    stakeUnit: s.deriv?.platform === 'mt5' ? 'lots' : undefined,
    timezone: s.profile.timezone || 'UTC',
    now: latest ? latest.openedAt : nowIso(),
    minSample: DEFAULT_MIN_SAMPLE,
  });
  mergeEvents(s, result.events, active);
  s.analysis = {
    engineVersion: result.engineVersion,
    baseline: result.baseline,
    features: result.features,
    evaluations: result.evaluations,
    summary: result.summary,
    context: result.context,
  };
}

interface Store {
  state: AppState;
  hydrated: boolean;
  userId: string | null;
  derivLive: {
    status:
      | 'idle'
      | 'connecting'
      | 'live'
      | 'reconnecting'
      | 'error'
      | 'stopped';
    detail?: string;
  };
  init: () => Promise<void>;
  setUser: (userId: string | null) => Promise<void>;
  applyRemoteSnapshot: (
    remote: Partial<AppState>,
    updatedAt?: string | null
  ) => void;
  signOut: () => Promise<void>;
  reanalyze: () => void;
  runScenario: (name: 'escalation' | 'calm') => SimulatedScenario | null;
  loadDerivTrades: (account: DerivConnectionState, trades: Trade[]) => void;
  ingestDerivTrades: (account: DerivConnectionState, trades: Trade[]) => void;
  startDerivLive: () => Promise<void>;
  stopDerivLive: () => void;
  startAlpacaLive: (key: string, secret: string) => void;
  disconnectDeriv: () => Promise<void>;
  clearActivity: () => void;
  resetDemo: () => void;
  activateConstitution: (draft: {
    name?: string;
    intent?: string;
    commitments?: Partial<Commitments>;
  }) => Constitution | null;
  acknowledgeEvent: (
    id: string,
    reflection: string
  ) => { event: BehaviouralEvent; intervention: Intervention } | null;
  recordReflection: (id: string, text: string) => BehaviouralEvent | null;
  startCooldown: (
    minutes: number,
    reason: string,
    eventId?: string | null
  ) => Cooldown | null;
  endCooldown: (id: string) => Cooldown | null;
  completeOnboarding: (profile: { name?: string; timezone?: string }) => Profile;
  updateProfile: (patch: Partial<Profile>) => Profile;
  updateSettings: (patch: Partial<AppState['settings']>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  exportData: () => string;
  deleteAll: () => Promise<void>;
}

export const useStore = create<Store>()((set, get) => {
  const mutate = (fn: (s: AppState) => void) => {
    const next = clone(get().state);
    fn(next);
    next.meta.updatedAt = nowIso();
    set({ state: next });
    void persist(next, get().userId);
  };

  return {
    state: blankState(),
    hydrated: false,
    userId: null,
    derivLive: { status: 'idle' },

    init: async () => {
      const local = await loadLocal();
      set({ state: local ?? blankState(), hydrated: true });
      void get().startDerivLive();
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user ?? null;
      if (user) await get().setUser(user.id);
      supabase.auth.onAuthStateChange((_event, session) => {
        const nextUser = session?.user?.id ?? null;
        void get().setUser(nextUser);
      });
    },

    setUser: async (userId) => {
      if (!userId || !supabase) {
        stopRealtime();
        set({ userId: null });
        const local = await loadLocal();
        if (local) set({ state: local });
        void get().startDerivLive();
        return;
      }
      const { data, error } = await supabase
        .from('paceguard_state')
        .select('state')
        .eq('user_id', userId)
        .maybeSingle();
      if (!error && data?.state) {
        const remote = data.state as Partial<AppState>;
        if (remote && remote.version === 1) {
          const merged = hydrate(remote);
          set({ userId, state: merged });
          await AsyncStorage.setItem(KEY, JSON.stringify(merged));
          scheduleBackendSync(userId, merged);
          startRealtime(userId, (next, updatedAt) =>
            get().applyRemoteSnapshot(next as Partial<AppState>, updatedAt)
          );
          void get().startDerivLive();
          return;
        }
      }
      set({ userId });
      await persist(get().state, userId);
      startRealtime(userId, (next, updatedAt) =>
        get().applyRemoteSnapshot(next as Partial<AppState>, updatedAt)
      );
      void get().startDerivLive();
    },

    applyRemoteSnapshot: (remote, updatedAt) => {
      if (!remote || remote.version !== 1) return;
      const local = get().state;
      const remoteTime = new Date(
        updatedAt || remote.meta?.updatedAt || 0
      ).getTime();
      const localTime = new Date(local.meta.updatedAt).getTime();
      if (!Number.isFinite(remoteTime) || remoteTime <= localTime) return;
      const merged = hydrate(remote);
      set({ state: merged });
      void AsyncStorage.setItem(KEY, JSON.stringify(merged));
      void get().startDerivLive();
    },

    signOut: async () => {
      cancelBackendSync();
      stopRealtime();
      if (supabase) await supabase.auth.signOut();
      set({ userId: null });
    },

    reanalyze: () => {
      mutate((s) => reanalyzeState(s));
    },

    runScenario: (name) => {
      get().stopDerivLive();
      let sim: SimulatedScenario | null = null;
      mutate((s) => {
        const result = generate(name, { seed: s.simulator.seed || SEED });
        sim = result;
        const trades = [...result.history, ...result.current].sort(
          (a, b) =>
            new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
        );
        s.trades = trades;
        s.sessions = deriveSessions(trades);
        s.events = [];
        s.interventions = [];
        s.cooldowns = [];
        s.notifications = [];
        s.simulator = {
          seed: result.seed,
          scenario: result.scenario,
          lastRun: nowIso(),
        };
        s.deriv = null;
        reanalyzeState(s);
      });
      return sim;
    },

    loadDerivTrades: (account, incomingTrades) => {
      mutate((s) => {
        const trades = incomingTrades
          .slice()
          .sort(
            (a, b) =>
              new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
          );
        s.trades = trades;
        s.sessions = deriveSessions(trades);
        s.events = [];
        s.interventions = [];
        s.cooldowns = [];
        s.notifications = [];
        s.simulator.scenario = null;
        s.simulator.lastRun = null;
        s.deriv = account;
        if (account.currency) {
          s.profile.currency = account.currency;
        }
        reanalyzeState(s);
      });
      get().stopDerivLive();
      if (account.platform !== 'mt5' && account.platform !== 'alpaca') {
        void get().startDerivLive();
      }
    },

    ingestDerivTrades: (account, incomingTrades) => {
      const current = get().state;
      if (current.deriv && current.deriv.accountId !== account.accountId) {
        return;
      }
      const known = new Set(current.trades.map((trade) => trade.id));
      const hasNew = incomingTrades.some((trade) => !known.has(trade.id));
      if (!hasNew && current.deriv) {
        const accountChanged =
          current.deriv.lastSyncedAt !== account.lastSyncedAt ||
          current.deriv.balance !== account.balance ||
          current.deriv.equity !== account.equity ||
          current.deriv.openPositionCount !== account.openPositionCount;
        if (accountChanged) {
          mutate((s) => {
            if (s.deriv?.accountId === account.accountId) s.deriv = { ...s.deriv, ...account };
          });
        }
        return;
      }

      mutate((s) => {
        if (s.deriv && s.deriv.accountId !== account.accountId) return;
        const merged = mergeDerivTrades(
          s.trades,
          incomingTrades,
          account.accountId
        );
        s.trades = merged;
        s.sessions = deriveSessions(merged);
        s.deriv = { ...(s.deriv ?? account), ...account };
        if (account.currency) s.profile.currency = account.currency;
        s.simulator.scenario = null;
        s.simulator.lastRun = null;
        reanalyzeState(s);
      });
    },

    startDerivLive: async () => {
      const conn = get().state.deriv;
      if (!conn || conn.platform === 'mt5' || conn.platform === 'alpaca') {
        if (derivStreamStop) get().stopDerivLive();
        set({ derivLive: { status: 'idle' } });
        return;
      }
      if (derivStreamStop && derivStreamAccount === conn.accountId) return;

      const { token, appId } = await loadDerivCredentials();
      if (!token) {
        if (derivStreamStop) get().stopDerivLive();
        set({
          derivLive: { status: 'idle', detail: 'No saved Deriv token' },
        });
        return;
      }

      get().stopDerivLive();
      derivStreamAccount = conn.accountId;
      set({ derivLive: { status: 'connecting' } });
      derivStreamStop = startDerivDemoStream(token, appId ?? undefined, {
        onTrades: (nextAccount, trades) =>
          get().ingestDerivTrades(nextAccount, trades),
        onStatus: (status, detail) => set({ derivLive: { status, detail } }),
      });
    },

    stopDerivLive: () => {
      if (derivStreamStop) {
        derivStreamStop();
        derivStreamStop = null;
      }
      derivStreamAccount = null;
      if (alpacaStreamStop) {
        alpacaStreamStop();
        alpacaStreamStop = null;
      }
      set({ derivLive: { status: 'stopped' } });
    },

    startAlpacaLive: (key, secret) => {
      get().stopDerivLive();
      set({ derivLive: { status: 'connecting' } });
      alpacaStreamStop = startAlpacaPaperStream(key, secret, {
        onData: (snapshot) => {
          get().ingestDerivTrades(snapshot.account, snapshot.trades);
          set({ derivLive: { status: 'live' } });
        },
        onStatus: (status, detail) => set({ derivLive: { status, detail } }),
      });
    },

    disconnectDeriv: async () => {
      get().stopDerivLive();
      if (!get().state.deriv?.platform || get().state.deriv?.platform === 'options') {
        await clearDerivToken();
      }
      mutate((s) => {
        s.deriv = null;
        s.trades = [];
        s.sessions = [];
        s.events = [];
        s.interventions = [];
        s.cooldowns = [];
        s.notifications = [];
        s.analysis = null;
      });
    },

    clearActivity: () => {
      get().stopDerivLive();
      mutate((s) => {
        s.trades = [];
        s.sessions = [];
        s.events = [];
        s.interventions = [];
        s.cooldowns = [];
        s.notifications = [];
        s.analysis = null;
        s.simulator.scenario = null;
        s.simulator.lastRun = null;
      });
    },

    resetDemo: () => {
      get().stopDerivLive();
      mutate((s) => {
        s.trades = [];
        s.sessions = [];
        s.events = [];
        s.interventions = [];
        s.cooldowns = [];
        s.notifications = [];
        s.analysis = null;
        s.simulator.scenario = null;
        s.simulator.lastRun = null;
      });
      void get().startDerivLive();
    },

    activateConstitution: (draft) => {
      const parsed = constitutionDraftSchema.safeParse({
        name: draft.name || 'My Trading Constitution',
        intent: draft.intent || '',
        commitments: {
          ...DEFAULT_COMMITMENTS,
          ...(draft.commitments || {}),
        },
      });
      if (!parsed.success) return null;
      const valid = parsed.data;

      const holder: { created: Constitution | null } = { created: null };
      mutate((s) => {
        const active = getActiveConstitution(s);
        const maxVersion = s.constitutions.reduce(
          (m, c) => Math.max(m, c.version || 0),
          0
        );
        if (active) active.status = 'archived';
        const next: Constitution = {
          id: uid('const'),
          name: valid.name,
          version: maxVersion + 1,
          status: 'active',
          intent: valid.intent,
          commitments: valid.commitments,
          rules: buildRules(valid.commitments),
          activatedAt: nowIso(),
          createdAt: nowIso(),
        };
        holder.created = next;
        s.constitutions.push(next);
        s.activeConstitutionId = next.id;
        if (s.trades.length) reanalyzeState(s);
      });
      const created = holder.created;
      if (created) {
        void logAudit(
          get().userId,
          'constitution.activate',
          'constitution',
          created.id,
          { version: created.version, rules: created.rules.length }
        );
      }
      return created;
    },

    acknowledgeEvent: (id, reflection) => {
      let out: {
        event: BehaviouralEvent;
        intervention: Intervention;
      } | null = null;
      mutate((s) => {
        const event = s.events.find((e) => e.id === id);
        if (!event) return;
        event.acknowledgedAt = event.acknowledgedAt || nowIso();
        event.reflectionResponse = reflection || event.reflectionResponse || '';
        const intervention: Intervention = {
          id: uid('int'),
          behaviouralEventId: id,
          interventionType: event.interventionLevel || 'awareness',
          status: 'acknowledged',
          messageKey: event.ruleId,
          reflection: reflection || '',
          createdAt: nowIso(),
          acknowledgedAt: nowIso(),
        };
        s.interventions.push(intervention);
        out = { event, intervention };
      });
      if (out) {
        void logAudit(
          get().userId,
          'event.acknowledge',
          'behavioural_event',
          id,
          { reflection: Boolean(reflection) }
        );
      }
      return out;
    },

    recordReflection: (id, text) => {
      mutate((s) => {
        const event = s.events.find((e) => e.id === id);
        if (!event) return;
        event.reflectionResponse = text || '';
        const existing = s.interventions.find(
          (i) => i.behaviouralEventId === id
        );
        if (existing) {
          existing.reflection = text || '';
        } else {
          s.interventions.push({
            id: uid('int'),
            behaviouralEventId: id,
            interventionType: event.interventionLevel || 'reflection',
            status: 'reflected',
            messageKey: event.ruleId,
            reflection: text || '',
            createdAt: nowIso(),
            acknowledgedAt: nowIso(),
          });
        }
      });
      const updated = get().state.events.find((e) => e.id === id) ?? null;
      if (updated) {
        void logAudit(
          get().userId,
          'event.reflect',
          'behavioural_event',
          id,
          { hasText: Boolean(text) }
        );
      }
      return updated;
    },

    startCooldown: (minutes, reason, eventId) => {
      const holder: { created: Cooldown | null } = { created: null };
      mutate((s) => {
        const startedAt = new Date();
        const endsAt = new Date(startedAt.getTime() + minutes * 60000);
        const next: Cooldown = {
          id: uid('cool'),
          sessionId: getLatestSessionId(s),
          startedAt: startedAt.toISOString(),
          endsAt: endsAt.toISOString(),
          minutes,
          reason: reason || 'Voluntary pause',
          status: 'active',
          eventId: eventId || null,
        };
        holder.created = next;
        s.cooldowns.push(next);
        if (eventId) {
          const ev = s.events.find((e) => e.id === eventId);
          if (ev) ev.cooldownId = next.id;
        }
      });
      const created = holder.created;
      if (created) {
        void logAudit(
          get().userId,
          'cooldown.start',
          'cooldown',
          created.id,
          { minutes: created.minutes, eventId: eventId ?? null }
        );
      }
      return created;
    },

    endCooldown: (id) => {
      let out: Cooldown | null = null;
      mutate((s) => {
        const c = s.cooldowns.find((x) => x.id === id);
        if (!c) return;
        c.status = 'completed';
        c.completedAt = nowIso();
        out = c;
      });
      if (out) {
        void logAudit(get().userId, 'cooldown.end', 'cooldown', id, {});
      }
      return out;
    },

    completeOnboarding: (profile) => {
      mutate((s) => {
        s.profile = {
          ...s.profile,
          ...profile,
          onboarded: true,
          consentAt: nowIso(),
        };
      });
      return get().state.profile;
    },

    updateProfile: (patch) => {
      mutate((s) => {
        s.profile = { ...s.profile, ...patch };
      });
      return get().state.profile;
    },

    updateSettings: (patch) => {
      mutate((s) => {
        s.settings = { ...s.settings, ...patch };
      });
    },

    markNotificationRead: (id) => {
      mutate((s) => {
        const notification = s.notifications.find((n) => n.id === id);
        if (notification && !notification.readAt) {
          notification.readAt = nowIso();
        }
      });
    },

    markAllNotificationsRead: () => {
      mutate((s) => {
        const now = nowIso();
        for (const notification of s.notifications) {
          if (!notification.readAt) notification.readAt = now;
        }
      });
    },

    exportData: () => {
      void logAudit(get().userId, 'data.export', 'user', get().userId, {});
      return JSON.stringify(
        {
          exportedAt: nowIso(),
          product: 'PaceGuard',
          note: 'Simulated events are labelled in each trade record.',
          data: get().state,
        },
        null,
        2
      );
    },

    deleteAll: async () => {
      get().stopDerivLive();
      await clearDerivToken();
      const userId = get().userId;
      cancelBackendSync();
      stopRealtime();
      void logAudit(userId, 'data.delete', 'user', userId, {});
      await clearBackend(userId);
      if (userId && supabase) {
        await supabase.from('paceguard_state').delete().eq('user_id', userId);
      }
      await AsyncStorage.removeItem(KEY);
      set({ state: blankState() });
    },
  };
});
