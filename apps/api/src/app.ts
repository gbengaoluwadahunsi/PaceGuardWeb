import Fastify, { type FastifyReply } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireUser } from './auth.js';
import { config } from './config.js';
import {
  consumeDerivState,
  createDerivAuth,
  encryptDerivTokens,
  exchangeDerivCode,
  revokeDerivToken,
} from './deriv.js';
import {
  buildRules,
  DEFAULT_COMMITMENTS,
  type Commitments,
  type RuleRow,
} from './rules.js';
import { supabaseAdmin } from './supabase.js';

const commitmentsSchema = z.object({
  maxStake: z.number().positive().max(100000),
  dailyLossLimit: z.number().positive().max(1000000),
  maxTradesPerHour: z.number().int().positive().max(1000),
  lossStreak: z.number().int().positive().max(100),
  stakeRatio: z.number().min(1).max(100),
  minReentrySeconds: z.number().int().min(0).max(86400),
  maxSessionMinutes: z.number().int().positive().max(1440),
});

const profilePatchSchema = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
});

const constitutionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  intent: z.string().trim().max(240).optional(),
  commitments: commitmentsSchema,
  rules: z
    .array(
      z.object({
        rule_type: z.string().min(1),
        config: z.record(z.number()),
        enabled: z.boolean().optional(),
      })
    )
    .optional(),
});

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

function fail(reply: FastifyReply, status: number, message: string) {
  return reply.code(status).send({ error: message });
}

function dbFail(reply: FastifyReply, error: { message: string }) {
  reply.log.error(error);
  return reply.code(500).send({ error: 'Database error' });
}

export async function buildApp() {
  const app = Fastify({ logger: true, bodyLimit: 1_000_000 });

  app.decorateRequest('userId', '');
  app.decorateRequest('userEmail', null);

  await app.register(helmet);
  await app.register(cors, { origin: true });
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error }, 'request failed');
    const err = error as { statusCode?: number; message?: string };
    const status =
      err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    reply.code(status).send({
      error: status === 500 ? 'Internal server error' : err.message,
    });
  });

  app.get('/health', async () => ({
    ok: true,
    service: 'paceguard-api',
    version: '1.0.0',
  }));

  app.get('/users/me', { preHandler: requireUser }, async (request, reply) => {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', request.userId)
      .maybeSingle();
    if (error) return dbFail(reply, error);
    if (data) return { profile: data };

    const { data: created, error: createError } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: request.userId,
        display_name:
          request.userEmail?.split('@')[0]?.slice(0, 80) ?? 'Trader',
        timezone: 'UTC',
      } as never)
      .select('*')
      .single();
    if (createError) return dbFail(reply, createError);
    return { profile: created };
  });

  app.patch(
    '/users/me',
    { preHandler: requireUser },
    async (request, reply) => {
      const parsed = profilePatchSchema.safeParse(request.body);
      if (!parsed.success) return fail(reply, 400, 'Invalid profile payload');
      const { data, error } = await supabaseAdmin
        .from('profiles')
        .update(parsed.data as never)
        .eq('id', request.userId)
        .select('*')
        .single();
      if (error) return dbFail(reply, error);
      return { profile: data };
    }
  );

  app.get(
    '/constitution/current',
    { preHandler: requireUser },
    async (request, reply) => {
      const { data: constitution, error } = await supabaseAdmin
        .from('constitutions')
        .select('*')
        .eq('user_id', request.userId)
        .eq('status', 'active')
        .maybeSingle();
      if (error) return dbFail(reply, error);
      if (!constitution) return { constitution: null, rules: [] };

      const { data: rules, error: rulesError } = await supabaseAdmin
        .from('constitution_rules')
        .select('*')
        .eq('constitution_id', constitution.id)
        .order('rule_type');
      if (rulesError) return dbFail(reply, rulesError);
      return { constitution, rules: rules ?? [] };
    }
  );

  app.post(
    '/constitution',
    { preHandler: requireUser },
    async (request, reply) => {
      const parsed = constitutionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid Constitution',
          issues: parsed.error.flatten(),
        });
      }
      const { count } = await supabaseAdmin
        .from('constitutions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', request.userId);
      const version = (count ?? 0) + 1;

      const { data: constitution, error } = await supabaseAdmin
        .from('constitutions')
        .insert({
          user_id: request.userId,
          local_id: `api-${randomUUID()}`,
          name: parsed.data.name,
          intent: parsed.data.intent ?? '',
          version,
          status: 'draft',
          commitments: parsed.data.commitments,
        } as never)
        .select('*')
        .single();
      if (error || !constitution) {
        return dbFail(reply, error ?? { message: 'insert failed' });
      }

      const rules: RuleRow[] = parsed.data.rules?.length
        ? parsed.data.rules.map((rule) => ({
            rule_type: rule.rule_type,
            config: rule.config,
            enabled: rule.enabled ?? true,
          }))
        : buildRules(parsed.data.commitments as Commitments);

      const { data: ruleRows, error: rulesError } = await supabaseAdmin
        .from('constitution_rules')
        .insert(
          rules.map((rule) => ({
            user_id: request.userId,
            local_id: `${constitution.id}:${rule.rule_type}`,
            constitution_id: constitution.id,
            rule_type: rule.rule_type,
            config: rule.config,
            enabled: rule.enabled,
          })) as never
        )
        .select('*');
      if (rulesError) return dbFail(reply, rulesError);
      return reply.code(201).send({ constitution, rules: ruleRows ?? [] });
    }
  );

  app.post(
    '/constitution/:id/activate',
    { preHandler: requireUser },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { data: existing, error } = await supabaseAdmin
        .from('constitutions')
        .select('id, user_id')
        .eq('id', id)
        .maybeSingle();
      if (error) return dbFail(reply, error);
      if (!existing || existing.user_id !== request.userId) {
        return fail(reply, 404, 'Constitution not found');
      }

      const { error: archiveError } = await supabaseAdmin
        .from('constitutions')
        .update({ status: 'archived' } as never)
        .eq('user_id', request.userId)
        .eq('status', 'active')
        .neq('id', id);
      if (archiveError) return dbFail(reply, archiveError);

      const { data, error: activateError } = await supabaseAdmin
        .from('constitutions')
        .update({
          status: 'active',
          activated_at: new Date().toISOString(),
        } as never)
        .eq('id', id)
        .select('*')
        .single();
      if (activateError) return dbFail(reply, activateError);

      await supabaseAdmin.from('audit_logs').insert({
        user_id: request.userId,
        action: 'constitution.activate',
        entity: 'constitution',
        entity_id: id,
        metadata: { version: data.version },
      } as never);
      return { constitution: data };
    }
  );

  app.get('/activity', { preHandler: requireUser }, async (request, reply) => {
    const parsed = paginationSchema.safeParse(request.query);
    if (!parsed.success) return fail(reply, 400, 'Invalid pagination');
    const { limit, offset } = parsed.data;
    const { data, error, count } = await supabaseAdmin
      .from('trades')
      .select('*', { count: 'exact' })
      .eq('user_id', request.userId)
      .order('opened_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) return dbFail(reply, error);
    return { items: data ?? [], count: count ?? 0, limit, offset };
  });

  app.get(
    '/behaviour/overview',
    { preHandler: requireUser },
    async (request, reply) => {
      const { data: baseline, error: baselineError } = await supabaseAdmin
        .from('behavioural_baselines')
        .select('*')
        .eq('user_id', request.userId)
        .order('computed_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (baselineError) return dbFail(reply, baselineError);

      const { data: events, error: eventsError, count } = await supabaseAdmin
        .from('behavioural_events')
        .select('*', { count: 'exact' })
        .eq('user_id', request.userId)
        .order('detected_at', { ascending: false })
        .limit(10);
      if (eventsError) return dbFail(reply, eventsError);

      return {
        baseline: baseline ?? null,
        eventCount: count ?? 0,
        latestEvents: events ?? [],
      };
    }
  );

  app.get(
    '/behaviour/events',
    { preHandler: requireUser },
    async (request, reply) => {
      const parsed = paginationSchema.safeParse(request.query);
      if (!parsed.success) return fail(reply, 400, 'Invalid pagination');
      const { limit, offset } = parsed.data;
      const { data, error, count } = await supabaseAdmin
        .from('behavioural_events')
        .select('*', { count: 'exact' })
        .eq('user_id', request.userId)
        .order('detected_at', { ascending: false })
        .range(offset, offset + limit - 1);
      if (error) return dbFail(reply, error);
      return { items: data ?? [], count: count ?? 0, limit, offset };
    }
  );

  app.get(
    '/behaviour/events/:id',
    { preHandler: requireUser },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { data: event, error } = await supabaseAdmin
        .from('behavioural_events')
        .select('*')
        .eq('id', id)
        .eq('user_id', request.userId)
        .maybeSingle();
      if (error) return dbFail(reply, error);
      if (!event) return fail(reply, 404, 'Event not found');

      const relatedIds = Array.isArray(event.related_trade_ids)
        ? (event.related_trade_ids as string[])
        : [];
      let relatedTrades: unknown[] = [];
      if (relatedIds.length) {
        const { data } = await supabaseAdmin
          .from('trades')
          .select('*')
          .eq('user_id', request.userId)
          .in('local_id', relatedIds);
        relatedTrades = data ?? [];
      }
      return { event, relatedTrades };
    }
  );

  app.get(
    '/interventions',
    { preHandler: requireUser },
    async (request, reply) => {
      const parsed = paginationSchema.safeParse(request.query);
      if (!parsed.success) return fail(reply, 400, 'Invalid pagination');
      const { limit, offset } = parsed.data;
      const { data, error, count } = await supabaseAdmin
        .from('interventions')
        .select('*', { count: 'exact' })
        .eq('user_id', request.userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);
      if (error) return dbFail(reply, error);
      return { items: data ?? [], count: count ?? 0, limit, offset };
    }
  );

  app.post(
    '/interventions/:id/acknowledge',
    { preHandler: requireUser },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const now = new Date().toISOString();
      const { data, error } = await supabaseAdmin
        .from('interventions')
        .update({ status: 'acknowledged', acknowledged_at: now } as never)
        .eq('id', id)
        .eq('user_id', request.userId)
        .select('*')
        .maybeSingle();
      if (error) return dbFail(reply, error);
      if (!data) return fail(reply, 404, 'Intervention not found');
      if (data.behavioural_event_id) {
        await supabaseAdmin
          .from('behavioural_events')
          .update({ acknowledged_at: now } as never)
          .eq('id', data.behavioural_event_id)
          .eq('user_id', request.userId);
      }
      return { intervention: data };
    }
  );

  app.post(
    '/interventions/:id/reflect',
    { preHandler: requireUser },
    async (request, reply) => {
      const parsed = z
        .object({ reflection: z.string().max(2000) })
        .safeParse(request.body);
      if (!parsed.success) return fail(reply, 400, 'Invalid reflection');
      const { id } = request.params as { id: string };
      const now = new Date().toISOString();
      const { data, error } = await supabaseAdmin
        .from('interventions')
        .update({
          reflection: parsed.data.reflection,
          status: 'reflected',
          acknowledged_at: now,
        } as never)
        .eq('id', id)
        .eq('user_id', request.userId)
        .select('*')
        .maybeSingle();
      if (error) return dbFail(reply, error);
      if (!data) return fail(reply, 404, 'Intervention not found');
      if (data.behavioural_event_id) {
        await supabaseAdmin
          .from('behavioural_events')
          .update({
            reflection_response: parsed.data.reflection,
            acknowledged_at: now,
          } as never)
          .eq('id', data.behavioural_event_id)
          .eq('user_id', request.userId);
      }
      return { intervention: data };
    }
  );

  app.post(
    '/interventions/cooldown',
    { preHandler: requireUser },
    async (request, reply) => {
      const parsed = z
        .object({
          eventId: z.string().uuid().optional(),
          minutes: z.number().int().min(1).max(120).default(10),
          reason: z.string().trim().max(240).default('Voluntary pause'),
        })
        .safeParse(request.body);
      if (!parsed.success) return fail(reply, 400, 'Invalid cooldown');

      const startedAt = new Date();
      const endsAt = new Date(
        startedAt.getTime() + parsed.data.minutes * 60000
      );
      const localId = `cool-${randomUUID()}`;
      const { data, error } = await supabaseAdmin
        .from('cooldowns')
        .insert({
          user_id: request.userId,
          local_id: localId,
          event_id: parsed.data.eventId ?? null,
          started_at: startedAt.toISOString(),
          ends_at: endsAt.toISOString(),
          minutes: parsed.data.minutes,
          reason: parsed.data.reason,
          status: 'active',
        } as never)
        .select('*')
        .single();
      if (error) return dbFail(reply, error);

      if (parsed.data.eventId) {
        await supabaseAdmin
          .from('behavioural_events')
          .update({ cooldown_local_id: localId } as never)
          .eq('id', parsed.data.eventId)
          .eq('user_id', request.userId);
      }
      return reply.code(201).send({ cooldown: data });
    }
  );

  app.get(
    '/analytics/summary',
    { preHandler: requireUser },
    async (request, reply) => {
      const from = new Date();
      from.setDate(from.getDate() - 30);
      const { data, error } = await supabaseAdmin
        .from('daily_metrics')
        .select('*')
        .eq('user_id', request.userId)
        .gte('metric_date', from.toISOString().slice(0, 10))
        .order('metric_date', { ascending: false });
      if (error) return dbFail(reply, error);
      return { items: data ?? [] };
    }
  );

  app.get(
    '/integrations/deriv/status',
    { preHandler: requireUser },
    async (request, reply) => {
      const { data, error } = await supabaseAdmin
        .from('deriv_connections')
        .select(
          'id, provider_account_id, status, connected_at, token_expiry, revoked_at'
        )
        .eq('user_id', request.userId)
        .order('connected_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return dbFail(reply, error);
      return { connection: data ?? null };
    }
  );

  app.post(
    '/integrations/deriv/connect',
    { preHandler: requireUser },
    async (request, reply) => {
      try {
        const url = await createDerivAuth(request.userId);
        return { url };
      } catch (error) {
        return fail(
          reply,
          400,
          error instanceof Error ? error.message : 'Deriv OAuth unavailable'
        );
      }
    }
  );

  app.get('/integrations/deriv/callback', async (request, reply) => {
    const { code, state } = request.query as {
      code?: string;
      state?: string;
    };
    if (!code || !state) return fail(reply, 400, 'Missing code or state');

    const stateRow = await consumeDerivState(state);
    if (!stateRow) return fail(reply, 400, 'Invalid or expired OAuth state');

    try {
      const tokens = await exchangeDerivCode(code, stateRow.code_verifier);
      const ciphertext = encryptDerivTokens(tokens);
      const providerAccountId =
        tokens.account_id || `deriv-${stateRow.user_id}`;
      const tokenExpiry = tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
        : null;

      const { error } = await supabaseAdmin
        .from('deriv_connections')
        .upsert(
          {
            user_id: stateRow.user_id,
            provider_account_id: providerAccountId,
            encrypted_token_reference: ciphertext,
            token_expiry: tokenExpiry,
            status: 'connected',
            connected_at: new Date().toISOString(),
            revoked_at: null,
          } as never,
          { onConflict: 'user_id,provider_account_id' }
        );
      if (error) throw new Error(error.message);

      await supabaseAdmin.from('audit_logs').insert({
        user_id: stateRow.user_id,
        action: 'deriv.connected',
        entity: 'deriv_connection',
        entity_id: providerAccountId,
        metadata: {},
      } as never);

      if ((request.headers.accept ?? '').includes('application/json')) {
        return { status: 'connected', providerAccountId };
      }
      return reply.redirect(
        `${config.appScheme}://deriv-connected?status=connected`
      );
    } catch (error) {
      request.log.error({ err: error }, 'Deriv callback failed');
      return fail(
        reply,
        502,
        error instanceof Error ? error.message : 'Deriv connection failed'
      );
    }
  });

  app.delete(
    '/integrations/deriv/connection',
    { preHandler: requireUser },
    async (request, reply) => {
      const { data, error } = await supabaseAdmin
        .from('deriv_connections')
        .select('*')
        .eq('user_id', request.userId)
        .eq('status', 'connected')
        .order('connected_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return dbFail(reply, error);
      if (!data) return fail(reply, 404, 'No active connection');

      if (data.encrypted_token_reference) {
        try {
          await revokeDerivToken(data.encrypted_token_reference);
        } catch (revokeError) {
          request.log.warn({ err: revokeError }, 'Deriv revoke failed');
        }
      }
      const { error: updateError } = await supabaseAdmin
        .from('deriv_connections')
        .update({
          status: 'revoked',
          revoked_at: new Date().toISOString(),
          encrypted_token_reference: null,
        } as never)
        .eq('id', data.id)
        .eq('user_id', request.userId);
      if (updateError) return dbFail(reply, updateError);

      await supabaseAdmin.from('audit_logs').insert({
        user_id: request.userId,
        action: 'deriv.disconnected',
        entity: 'deriv_connection',
        entity_id: data.provider_account_id,
        metadata: {},
      } as never);
      return { status: 'revoked' };
    }
  );

  return app;
}

export const defaultCommitments = DEFAULT_COMMITMENTS;
