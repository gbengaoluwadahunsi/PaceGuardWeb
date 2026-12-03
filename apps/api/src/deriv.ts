import { createHash, randomBytes } from 'node:crypto';
import { config, requireDerivConfig } from './config.js';
import { decryptSecret, encryptSecret } from './crypto.js';
import { supabaseAdmin } from './supabase.js';

export type DerivTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  account_id?: string;
  [key: string]: unknown;
};

export type OAuthStateRow = {
  id: string;
  user_id: string;
  code_verifier: string;
  expires_at: string;
  consumed_at: string | null;
};

export async function createDerivAuth(userId: string): Promise<string> {
  requireDerivConfig();
  if (!config.tokenEncryptionKey) {
    throw new Error('TOKEN_ENCRYPTION_KEY is not configured');
  }

  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');

  const { error } = await supabaseAdmin.from('deriv_oauth_states').insert({
    user_id: userId,
    state,
    code_verifier: verifier,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  } as never);
  if (error) throw new Error(error.message);

  const url = new URL(config.deriv.authUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.deriv.clientId);
  url.searchParams.set('redirect_uri', config.deriv.redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  if (config.deriv.scope) url.searchParams.set('scope', config.deriv.scope);
  return url.toString();
}

export async function consumeDerivState(
  state: string
): Promise<OAuthStateRow | null> {
  const { data, error } = await supabaseAdmin
    .from('deriv_oauth_states')
    .select('id, user_id, code_verifier, expires_at, consumed_at')
    .eq('state', state)
    .maybeSingle();
  if (error || !data) return null;

  const row = data as OAuthStateRow;
  if (row.consumed_at) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;

  const { error: updateError } = await supabaseAdmin
    .from('deriv_oauth_states')
    .update({ consumed_at: new Date().toISOString() } as never)
    .eq('id', row.id);
  if (updateError) return null;
  return row;
}

export async function exchangeDerivCode(
  code: string,
  verifier: string
): Promise<DerivTokenResponse> {
  requireDerivConfig();
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.deriv.redirectUri,
    client_id: config.deriv.clientId,
    client_secret: config.deriv.clientSecret,
    code_verifier: verifier,
  });

  const response = await fetch(config.deriv.tokenUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    },
    body,
  });
  if (!response.ok) {
    throw new Error(`Deriv token exchange failed (${response.status})`);
  }
  return (await response.json()) as DerivTokenResponse;
}

export function encryptDerivTokens(tokens: DerivTokenResponse): string {
  if (!config.tokenEncryptionKey) {
    throw new Error('TOKEN_ENCRYPTION_KEY is not configured');
  }
  return encryptSecret(
    JSON.stringify({
      accessToken: tokens.access_token ?? '',
      refreshToken: tokens.refresh_token ?? '',
    }),
    config.tokenEncryptionKey
  );
}

export async function revokeDerivToken(ciphertext: string): Promise<void> {
  if (!config.deriv.revokeUrl || !config.tokenEncryptionKey) return;
  const tokens = JSON.parse(
    decryptSecret(ciphertext, config.tokenEncryptionKey)
  ) as { accessToken?: string; refreshToken?: string };
  const token = tokens.refreshToken || tokens.accessToken;
  if (!token) return;
  const body = new URLSearchParams({
    token,
    client_id: config.deriv.clientId,
    client_secret: config.deriv.clientSecret,
  });
  await fetch(config.deriv.revokeUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    body,
  });
}
