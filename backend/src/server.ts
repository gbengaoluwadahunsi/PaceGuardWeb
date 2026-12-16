import { buildApp } from './app.js';
import { config } from './config.js';

const app = await buildApp({
  apiKey: config.apiKey,
  corsOrigin: config.corsOrigin,
});

try {
  await app.listen({ port: config.port, host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}
