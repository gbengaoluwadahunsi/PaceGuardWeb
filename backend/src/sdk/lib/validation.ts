import { z } from 'zod';

export const commitmentsSchema = z.object({
  maxStake: z.number().positive().max(100000),
  dailyLossLimit: z.number().positive().max(1000000),
  maxTradesPerHour: z.number().int().positive().max(1000),
  lossStreak: z.number().int().positive().max(100),
  stakeRatio: z.number().min(1).max(100),
  minReentrySeconds: z.number().int().min(0).max(86400),
  maxSessionMinutes: z.number().int().positive().max(1440),
});

export const constitutionDraftSchema = z.object({
  name: z.string().trim().min(1).max(80),
  intent: z.string().trim().max(240),
  commitments: commitmentsSchema,
});

export type ValidConstitutionDraft = z.infer<typeof constitutionDraftSchema>;
