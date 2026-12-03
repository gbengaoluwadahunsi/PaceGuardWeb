import type { FastifyReply, FastifyRequest } from 'fastify';
import { supabaseAdmin } from './supabase.js';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
    userEmail: string | null;
  }
}

export async function requireUser(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    void reply.code(401).send({ error: 'Unauthorized' });
    return;
  }

  const token = header.slice('Bearer '.length);
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    void reply.code(401).send({ error: 'Unauthorized' });
    return;
  }

  request.userId = data.user.id;
  request.userEmail = data.user.email ?? null;
}
