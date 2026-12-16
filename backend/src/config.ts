import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT ?? 4000),
  /** Server-side only. Never prefix with VITE_ or EXPO_PUBLIC_. */
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
  /** Allowed CORS origin; '*' by default for the local demo. */
  corsOrigin: process.env.PACE_GUARD_CORS_ORIGIN ?? '*',
  /** Optional bearer token guarding /v1/assess. Empty = open (demo only). */
  apiKey: process.env.PACE_GUARD_API_KEY ?? '',
};
