import { create } from 'zustand';
import { storage as AsyncStorage } from '../lib/storage';
import { analyze, DEFAULT_MIN_SAMPLE } from '@sdk/engine';
import { generate, SEED } from '@sdk/simulator';
import { REPLAY_BASE_TIME } from '@sdk/replay';
import { buildRules, DEFAULT_COMMITMENTS } from '@sdk/data/constitution';
import { defaultTimezone, nowIso, uid } from '@sdk/lib/format';
import { constitutionDraftSchema } from '@sdk/lib/validation';
import type {
  AppState,
  BehaviouralEvent,
  Commitments,
  Constitution,
  Profile,
  Session,
  SimulatedScenario,
  Trade,
} from '@sdk/types';

const KEY = 'paceguard:v1';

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
    simulator: { seed: SEED, scenario: null, lastRun: null },
    analysis: null,
    meta: { createdAt: nowIso(), updatedAt: nowIso() },
  };
}

function hydrate(parsed: Partial<AppState>): AppState {
  const base = blankState();
  const trades = parsed.trades ?? [];
  const hasExternalAccount =
    Boolean(parsed.deriv) ||
    trades.some((t) => !t.simulated || t.source !== 'simulator');
  if (hasExternalAccount) {
    return {
      ...base,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      constitutions: parsed.constitutions ?? [],
      activeConstitutionId: parsed.activeConstitutionId ?? null,
      simulator: { ...base.simulator, ...(parsed.simulator || {}) },
      meta: { ...base.meta, ...(parsed.meta || {}) },
    };
  }
  return {
    ...base,
    profile: { ...base.profile, ...(parsed.profile || {}) },
    simulator: { ...base.simulator, ...(parsed.simulator || {}) },
    meta: { ...base.meta, ...(parsed.meta || {}) },
    constitutions: parsed.constitutions ?? base.constitutions,
    activeConstitutionId: parsed.activeConstitutionId ?? base.activeConstitutionId,
    trades,
    sessions: parsed.sessions ?? base.sessions,
    events: parsed.events ?? base.events,
    analysis: parsed.analysis ?? base.analysis,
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

async function persist(state: AppState): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(state));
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

function mergeEvents(
  s: AppState,
  candidates: BehaviouralEvent[],
  active: Constitution | null
): void {
  const byKey: Record<string, BehaviouralEvent> = {};
  for (const e of s.events) {
    if (e.dedupeKey) byKey[e.dedupeKey] = e;
  }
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
      byKey[c.dedupeKey] = c;
    }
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
  const allSimulated = s.trades.length > 0 && s.trades.every((t) => t.simulated);
  const result = analyze({
    trades: s.trades,
    constitution: active || { rules: [] },
    sessionId,
    currency: s.profile.currency || 'USD',
    timezone: allSimulated ? 'UTC' : s.profile.timezone || 'UTC',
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
  init: () => Promise<void>;
  reanalyze: () => void;
  runScenario: (name: 'escalation' | 'calm') => SimulatedScenario | null;
  startLiveFeed: (name: 'escalation' | 'calm') => void;
  ingestTrade: (trade: Trade) => void;
  resetDemo: () => void;
  activateConstitution: (draft: {
    name?: string;
    intent?: string;
    commitments?: Partial<Commitments>;
  }) => Constitution | null;
  completeOnboarding: (profile: { name?: string; timezone?: string }) => Profile;
  updateProfile: (patch: Partial<Profile>) => Profile;
  exportData: () => string;
  deleteAll: () => Promise<void>;
}

export const useStore = create<Store>()((set, get) => {
  const mutate = (fn: (s: AppState) => void) => {
    const next = clone(get().state);
    fn(next);
    next.meta.updatedAt = nowIso();
    set({ state: next });
    void persist(next);
  };

  return {
    state: blankState(),
    hydrated: false,

    init: async () => {
      const local = await loadLocal();
      set({ state: local ?? blankState(), hydrated: true });
    },

    reanalyze: () => {
      mutate((s) => reanalyzeState(s));
    },

    runScenario: (name) => {
      let sim: SimulatedScenario | null = null;
      mutate((s) => {
        const result = generate(name, {
          seed: s.simulator.seed || SEED,
          baseTime: REPLAY_BASE_TIME,
        });
        sim = result;
        const trades = [...result.history, ...result.current].sort(
          (a, b) =>
            new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
        );
        s.trades = trades;
        s.sessions = deriveSessions(trades);
        s.events = [];
        s.simulator = {
          seed: result.seed,
          scenario: result.scenario,
          lastRun: nowIso(),
        };
        reanalyzeState(s);
      });
      return sim;
    },

    startLiveFeed: (name) => {
      mutate((s) => {
        const seed = s.simulator.seed || SEED;
        const baseline = generate(name, { seed, baseTime: REPLAY_BASE_TIME }).history;
        s.trades = baseline;
        s.sessions = deriveSessions(baseline);
        s.events = [];
        s.analysis = null;
        s.simulator = {
          seed,
          scenario: name,
          lastRun: null,
        };
      });
    },

    ingestTrade: (trade) => {
      mutate((s) => {
        if (s.trades.some((t) => t.id === trade.id)) return;
        s.trades.push(trade);
        s.trades.sort(
          (a, b) =>
            new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
        );
        s.sessions = deriveSessions(s.trades);
        s.simulator = {
          ...s.simulator,
          seed: s.simulator.seed || SEED,
          lastRun: nowIso(),
        };
        reanalyzeState(s);
      });
    },

    resetDemo: () => {
      mutate((s) => {
        s.trades = [];
        s.sessions = [];
        s.events = [];
        s.analysis = null;
        s.simulator.scenario = null;
        s.simulator.lastRun = null;
      });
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
      return holder.created;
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

    exportData: () => {
      return JSON.stringify(
        {
          exportedAt: nowIso(),
          product: 'PaceGuard',
          note: 'Synthetic demo data; simulated events are labelled in each trade record.',
          data: get().state,
        },
        null,
        2
      );
    },

    deleteAll: async () => {
      await AsyncStorage.removeItem(KEY);
      set({ state: blankState() });
    },
  };
});
