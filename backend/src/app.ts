import Fastify from 'fastify';
import { assessTrades } from './assess.js';

export interface BuildAppOptions {
  /** Optional bearer token guarding /v1/assess. Empty means open (demo only). */
  apiKey?: string;
  /** Allowed CORS origin. */
  corsOrigin?: string;
}

export async function buildApp(opts: BuildAppOptions = {}) {
  const apiKey = opts.apiKey ?? '';
  const corsOrigin = opts.corsOrigin ?? '*';
  const app = Fastify({ logger: true, bodyLimit: 1024 * 1024 });

  app.addHook('onRequest', async (request, reply) => {
    reply.header('Access-Control-Allow-Origin', corsOrigin);
    reply.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    reply.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (request.method === 'OPTIONS') {
      return reply.status(204).send();
    }
  });

  app.get('/health', async () => ({
    ok: true,
    service: 'paceguard-api',
    version: '1.0.0',
  }));

  app.post(
    '/v1/assess',
    {
      preHandler: async (request, reply) => {
        if (apiKey) {
          const auth = request.headers.authorization ?? '';
          if (auth !== `Bearer ${apiKey}`) {
            return reply.status(401).send({ ok: false, error: 'unauthorized' });
          }
        }
      },
    },
    async (request, reply) => {
      const outcome = assessTrades(request.body);
      if (!outcome.ok) {
        return reply.status(outcome.status).send({
          ok: false,
          error: outcome.error,
          details: outcome.details,
        });
      }
      return reply.send({
        ok: true,
        readOnly: true,
        notice:
          'Read-only assessment. PaceGuard never places, blocks, delays or recommends a trade.',
        ...outcome.result,
      });
    }
  );

  return app;
}
