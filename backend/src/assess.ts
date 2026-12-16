import { z } from 'zod';
import { analyze } from './sdk/engine/index';
import { buildRules, DEFAULT_COMMITMENTS } from './sdk/data/constitution';
import { fingerprint } from './sdk/replay';
import {
  runDeterministicAgents,
  type AgentConfig,
  type AgentReport,
} from './sdk/agents';
import type { Commitments, Outcome, Trade } from './sdk/types';

const commitmentSchema = z
  .object({
    maxStake: z.number().finite().positive(),
    dailyLossLimit: z.number().finite().positive(),
    maxTradesPerHour: z.number().int().positive(),
    lossStreak: z.number().int().positive(),
    stakeRatio: z.number().finite().min(1),
    minReentrySeconds: z.number().int().min(0),
    maxSessionMinutes: z.number().int().positive(),
  })
  .partial();

const outcomeSchema = z.enum(['win', 'loss', 'break_even', 'void', 'unknown']);

const tradeSchema = z
  .object({
    id: z.string().min(1),
    sessionId: z.string().min(1),
    openedAt: z.string().min(1),
    closedAt: z.string().min(1).optional(),
    stake: z.number().finite().nonnegative(),
    profit: z.number().finite(),
    payout: z.number().finite().nonnegative().optional(),
    outcome: outcomeSchema.optional(),
    currency: z.string().min(1).default('USD'),
    simulated: z.boolean(),
    raw: z.record(z.unknown()).optional(),
  })
  .transform((t): Trade => {
    const outcome: Outcome =
      t.outcome ??
      (t.profit > 0 ? 'win' : t.profit < 0 ? 'loss' : 'break_even');
    const closedAt = t.closedAt ?? t.openedAt;
    return {
      id: t.id,
      userId: 'api-user',
      accountId: 'api-account',
      sessionId: t.sessionId,
      source: t.simulated ? 'simulator' : 'deriv',
      provider: t.simulated ? 'no-provider' : 'api',
      providerContractId: t.id,
      stake: t.stake,
      payout: t.payout ?? Math.max(0, t.stake + t.profit),
      profit: t.profit,
      currency: t.currency,
      outcome,
      openedAt: t.openedAt,
      closedAt,
      receivedAt: closedAt,
      simulated: t.simulated,
      raw: t.raw,
    };
  });

const agentConfigSchema = z
  .object({
    martingaleMinRises: z.number().int().min(1).max(100),
    givebackThreshold: z.number().finite().nonnegative(),
    burstWindowMinutes: z.number().int().min(1).max(1440),
    burstMaxTrades: z.number().int().min(1).max(5000),
    postBreachMinTrades: z.number().int().min(0).max(5000),
  })
  .partial();

export const assessRequestSchema = z.object({
  trades: z.array(tradeSchema).min(1).max(5000),
  commitments: commitmentSchema.optional(),
  agentConfig: agentConfigSchema.optional(),
  sessionId: z.string().min(1).nullable().optional(),
  currency: z.string().min(1).default('USD'),
  timezone: z.string().min(1).default('UTC'),
  now: z.string().min(1).optional(),
  minSample: z.number().int().min(1).max(1000).optional(),
});

export type AssessRequest = z.input<typeof assessRequestSchema>;

export type AssessResult =
  | {
      ok: true;
      result: ReturnType<typeof analyze> & {
        fingerprint: string;
        agents: AgentReport;
      };
    }
  | { ok: false; status: number; error: string; details?: unknown };

export function assessTrades(input: unknown): AssessResult {
  const parsed = assessRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_request',
      details: parsed.error.issues,
    };
  }
  const body = parsed.data;

  const simulatedCount = body.trades.filter((t) => t.simulated).length;
  if (simulatedCount > 0 && simulatedCount < body.trades.length) {
    return {
      ok: false,
      status: 400,
      error: 'mixed_simulated_and_live_trades',
      details:
        'Do not mix simulated and non-simulated trades in one assessment. Send one data class per request.',
    };
  }

  const commitments: Commitments = {
    ...DEFAULT_COMMITMENTS,
    ...(body.commitments ?? {}),
  };
  const sessionId =
    body.sessionId === undefined
      ? body.trades[body.trades.length - 1].sessionId
      : body.sessionId;
  const result = analyze({
    trades: body.trades,
    constitution: { rules: buildRules(commitments) },
    sessionId,
    currency: body.currency,
    timezone: body.timezone,
    now: body.now,
    minSample: body.minSample,
  });
  const agents = runDeterministicAgents(
    {
      trades: body.trades,
      commitments,
      sessionId,
      currency: body.currency,
      timezone: body.timezone,
      now: body.now,
      minSample: body.minSample,
      analysis: result,
    },
    body.agentConfig as Partial<AgentConfig> | undefined
  );

  return {
    ok: true,
    result: { ...result, fingerprint: fingerprint(result), agents },
  };
}
