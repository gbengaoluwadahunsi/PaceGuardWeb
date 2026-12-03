import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  supabaseUrl: required('SUPABASE_URL'),
  supabaseServiceRoleKey: required('SUPABASE_SERVICE_ROLE_KEY'),
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY ?? '',
  appScheme: process.env.APP_SCHEME ?? 'paceguard',
  deriv: {
    clientId: process.env.DERIV_CLIENT_ID ?? '',
    clientSecret: process.env.DERIV_CLIENT_SECRET ?? '',
    redirectUri: process.env.DERIV_REDIRECT_URI ?? '',
    authUrl:
      process.env.DERIV_AUTH_URL ?? 'https://oauth.deriv.com/oauth2/authorize',
    tokenUrl:
      process.env.DERIV_TOKEN_URL ?? 'https://oauth.deriv.com/oauth2/token',
    revokeUrl: process.env.DERIV_REVOKE_URL ?? '',
    scope: process.env.DERIV_SCOPE ?? '',
  },
};

export function requireDerivConfig(): void {
  if (
    !config.deriv.clientId ||
    !config.deriv.clientSecret ||
    !config.deriv.redirectUri
  ) {
    throw new Error('Deriv OAuth is not configured');
  }
}
