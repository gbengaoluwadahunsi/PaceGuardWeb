import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT ?? 4000),
  /** Server-side only. Never prefix with VITE_ or EXPO_PUBLIC_. */
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
};
