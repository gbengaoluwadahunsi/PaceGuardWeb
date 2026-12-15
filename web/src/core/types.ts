export type Outcome = 'win' | 'loss' | 'break_even' | 'void' | 'unknown';

export type Severity = 'info' | 'attention' | 'elevated' | 'critical';

export type Confidence = 'low' | 'moderate' | 'high' | 'not_assessed';

export type DataQuality = 'poor' | 'acceptable' | 'good';

export type InterventionLevel =
  | 'awareness'
  | 'reflection'
  | 'regulation'
  | 'reinforcement';

export type RuleType =
  | 'max_stake'
  | 'daily_loss_limit'
  | 'trade_frequency'
  | 'loss_streak_pause'
  | 'post_loss_stake_escalation'
  | 'rapid_re_entry'
  | 'extended_session'
  | 'pace_trend'
  | 'stake_trend'
  | 'post_win_stake_escalation'
  | 'steady_after_wins';

export type RuleKind = 'risk' | 'trend' | 'positive';

export type RuleStatus =
  | 'evaluated'
  | 'insufficient_data'
  | 'not_applicable'
  | 'error';

export interface Trade {
  id: string;
  userId: string;
  accountId: string;
  sessionId: string;
  source: 'simulator' | 'deriv' | 'alpaca';
  provider: string;
  providerContractId: string;
  stake: number;
  payout: number;
  profit: number;
  currency: string;
  outcome: Outcome;
  openedAt: string;
  closedAt: string;
  receivedAt: string;
  simulated: boolean;
  raw?: Record<string, unknown>;
}

export interface Session {
  id: string;
  startedAt: string;
  endedAt: string;
  source: string;
  count: number;
}

export interface Commitments {
  maxStake: number;
  dailyLossLimit: number;
  maxTradesPerHour: number;
  lossStreak: number;
  stakeRatio: number;
  minReentrySeconds: number;
  maxSessionMinutes: number;
}

export type RuleConfig = Partial<Record<keyof Commitments, number>>;

export interface Rule {
  id: string;
  type: RuleType;
  enabled: boolean;
  config: RuleConfig;
}

export interface Constitution {
  id: string;
  name: string;
  version: number;
  status: 'active' | 'archived';
  intent: string;
  commitments: Commitments;
  rules: Rule[];
  activatedAt: string;
  createdAt: string;
}

export interface EvidenceItem {
  metric: string;
  observedValue: number | string | null;
  comparisonValue: number | string | null;
  unit: string;
  explanation: string;
  sampleCount?: number;
}

export interface Evaluation {
  ruleId: RuleType;
  ruleVersion: string;
  engineVersion: string;
  status: RuleStatus;
  triggered: boolean;
  severity: Severity;
  confidence: Confidence;
  dataQuality: DataQuality;
  title?: string;
  interventionLevel?: InterventionLevel | null;
  message?: string;
  reflection?: string | null;
  evidence: EvidenceItem[];
  relatedTradeIds?: string[];
  kind?: RuleKind;
  error?: string;
}

export interface PostLoss {
  lossAt: string;
  lossStake: number;
  nextTradeAt: string | null;
  nextStake: number | null;
  reentrySeconds: number | null;
  stakeRatio: number | null;
}

export interface PostWin {
  winAt: string;
  winStake: number;
  nextTradeAt: string | null;
  nextStake: number | null;
  reentrySeconds: number | null;
  stakeRatio: number | null;
}

export interface Features {
  eligibleCount: number;
  totalCount: number;
  windowStart: string | null;
  windowEnd: string | null;
  tradesLastHour: number;
  sessionDurationMinutes: number;
  intervalMedianSeconds: number;
  intervalP25Seconds: number;
  intervalP75Seconds: number;
  stakeMedian: number;
  stakeMad: number;
  stakeMax: number;
  stakeVariability: number;
  netProfit: number;
  /** Net result across every eligible trade on the current calendar day. */
  dailyNetProfit: number;
  /** Number of eligible trades on the current calendar day. */
  dailyEligibleCount: number;
  lossStreak: number;
  maxLossStreak: number;
  winStreak: number;
  maxWinStreak: number;
  winCount: number;
  lossCount: number;
  winRate: number | null;
  avgWin: number | null;
  avgLoss: number | null;
  profitFactor: number | null;
  postLoss: PostLoss | null;
  postWin: PostWin | null;
  featureVersion: string;
}

export interface Baseline {
  status: 'ready' | 'insufficient_data';
  sampleCount: number;
  minSample: number;
  quality: DataQuality;
  featureVersion: string;
  computedAt: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  stakeMedian?: number;
  stakeMad?: number;
  stakeP25?: number;
  stakeP75?: number;
  intervalMedianSeconds?: number;
  intervalMadSeconds?: number;
  frequencyPerHour?: number;
  spanHours?: number;
  winRate?: number | null;
  avgWin?: number | null;
  avgLoss?: number | null;
  profitFactor?: number | null;
}

export interface Summary {
  behaviouralState: 'stable' | 'watch' | 'elevated';
  topSeverity: Severity;
  topEvaluation: Evaluation | null;
  triggeredCount: number;
  breachCount: number;
  trendCount: number;
  positiveCount: number;
  evaluatedCount: number;
  passedCount: number;
  adherenceRate: number | null;
  features: Features;
}

export interface BehaviouralEvent {
  id: string | null;
  dedupeKey: string;
  ruleId: RuleType;
  eventType: RuleType;
  title?: string;
  severity: Severity;
  interventionLevel?: InterventionLevel | null;
  message?: string;
  reflection?: string | null;
  evidence: EvidenceItem[];
  confidence: Confidence;
  dataQuality: DataQuality;
  engineVersion: string;
  ruleVersion: string;
  relatedTradeIds: string[];
  kind?: RuleKind;
  sessionId: string | null;
  detectedAt: string | null;
  acknowledgedAt?: string | null;
  resolvedAt?: string | null;
  constitutionId?: string | null;
  constitutionVersion?: number | null;
  reflectionResponse?: string;
  cooldownId?: string | null;
}

export interface AnalysisResult {
  engineVersion: string;
  featureVersion: string;
  ruleVersion: string;
  baseline: Baseline;
  features: Features;
  evaluations: Evaluation[];
  events: BehaviouralEvent[];
  summary: Summary;
  context: {
    sessionId: string | null;
    now: string | null;
    currency: string;
  };
}

export interface AnalysisSnapshot {
  engineVersion: string;
  baseline: Baseline;
  features: Features;
  evaluations: Evaluation[];
  summary: Summary;
  context: {
    sessionId: string | null;
    now: string | null;
    currency: string;
  };
}

export interface AnalyzeInput {
  trades: Trade[];
  constitution: { rules: Rule[] } | null;
  sessionId: string | null;
  currency?: string;
  /** Unit for stake evidence; defaults to the currency. MT5 trades use 'lots'. */
  stakeUnit?: string;
  /** IANA timezone used to group trades into calendar days; defaults to UTC. */
  timezone?: string;
  now?: string | null;
  minSample?: number;
}

export interface RuleContext {
  trades: Trade[];
  sessionTrades: Trade[];
  sessionEligible: Trade[];
  sessionId: string | null;
  features: Features;
  baseline: Baseline;
  minSample: number;
  currency: string;
  stakeUnit: string;
  timezone: string;
  /** Eligible trades on the same calendar day (in `timezone`) as `now`. */
  dailyEligible: Trade[];
  now: string | null;
}

export interface Intervention {
  id: string;
  behaviouralEventId: string;
  interventionType: InterventionLevel | 'awareness';
  status: 'acknowledged' | 'reflected';
  messageKey: RuleType;
  reflection: string;
  createdAt: string;
  acknowledgedAt: string;
}

export interface Cooldown {
  id: string;
  sessionId: string | null;
  startedAt: string;
  endsAt: string;
  minutes: number;
  reason: string;
  status: 'active' | 'completed';
  eventId: string | null;
  completedAt?: string;
}

export interface Profile {
  name: string;
  timezone: string;
  onboarded: boolean;
  consentAt: string | null;
  currency: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  eventId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface SimulatorState {
  seed: number;
  scenario: 'escalation' | 'calm' | null;
  lastRun: string | null;
}

export interface DerivConnectionState {
  accountId: string;
  currency: string;
  balance: number;
  equity?: number;
  openPositionCount?: number;
  lastSyncedAt: string;
  isVirtual: boolean;
  /** 'mt5' when trades came from an MT5 history report (stakes are lots). */
  platform?: 'options' | 'mt5' | 'alpaca';
}

export interface AppState {
  version: 1;
  profile: Profile;
  constitutions: Constitution[];
  activeConstitutionId: string | null;
  trades: Trade[];
  sessions: Session[];
  events: BehaviouralEvent[];
  interventions: Intervention[];
  cooldowns: Cooldown[];
  notifications: AppNotification[];
  simulator: SimulatorState;
  deriv?: DerivConnectionState | null;
  analysis: AnalysisSnapshot | null;
  settings: { notifications: boolean };
  meta: { createdAt: string; updatedAt: string };
}

export interface SimulatedScenario {
  seed: number;
  scenario: 'escalation' | 'calm';
  generatedAt: string;
  history: Trade[];
  current: Trade[];
  meta: {
    historySessionId: string;
    currentSessionId: string;
    historyCount: number;
    currentCount: number;
    simulated: true;
  };
}
