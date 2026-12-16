import Fastify from 'fastify';
import { assessTrades } from './assess.js';

export async function buildApp() {
  const app = Fastify({ logger: true });

  app.get('/health', async () => ({
    ok: true,
    service: 'paceguard-api',
    version: '1.0.0',
  }));

  app.post('/v1/assess', async (request, reply) => {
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
  });

  return app;
}
