import { createAdminClient } from '@/lib/supabase/admin';
import { getShiprocketConfig } from './config';

const PROVIDER_KEY = 'shiprocket';
// Shiprocket tokens are valid for 240 hours (10 days); refresh 1 hour early.
const TOKEN_TTL_MS = 239 * 60 * 60 * 1000;
const EXPIRY_SAFETY_BUFFER_MS = 5 * 60 * 1000;

let memoryCache: { token: string; expiresAtMs: number } | null = null;
let inFlightLogin: Promise<string> | null = null;

function isFresh(expiresAtMs: number): boolean {
  return expiresAtMs - EXPIRY_SAFETY_BUFFER_MS > Date.now();
}

async function readTokenFromDb(): Promise<{ token: string; expiresAtMs: number } | null> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('shipping_provider_tokens')
      .select('access_token, expires_at')
      .eq('provider', PROVIDER_KEY)
      .maybeSingle();

    if (error || !data?.access_token || !data?.expires_at) {
      return null;
    }

    const expiresAtMs = new Date(data.expires_at).getTime();
    if (Number.isNaN(expiresAtMs) || !isFresh(expiresAtMs)) {
      return null;
    }

    return { token: data.access_token, expiresAtMs };
  } catch {
    return null;
  }
}

async function saveTokenToDb(token: string, expiresAtMs: number): Promise<void> {
  try {
    const supabase = createAdminClient();
    await supabase.from('shipping_provider_tokens').upsert(
      {
        provider: PROVIDER_KEY,
        access_token: token,
        expires_at: new Date(expiresAtMs).toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'provider' }
    );
  } catch (err) {
    console.warn('[Shiprocket] Unable to persist auth token to DB:', err instanceof Error ? err.message : 'unknown');
  }
}

export async function clearShiprocketTokenCache(): Promise<void> {
  memoryCache = null;
  try {
    const supabase = createAdminClient();
    await supabase.from('shipping_provider_tokens').delete().eq('provider', PROVIDER_KEY);
  } catch {
    // Non-fatal
  }
}

async function loginAndFetchToken(): Promise<string> {
  const { baseUrl, email, password } = getShiprocketConfig();
  if (!email || !password) {
    throw new Error('Shiprocket credentials are not configured (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD).');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: controller.signal,
      cache: 'no-store',
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.token) {
      const msg =
        typeof data?.message === 'string'
          ? data.message
          : `Shiprocket authentication failed (HTTP ${res.status})`;
      throw new Error(msg);
    }

    const token = String(data.token);
    const expiresAtMs = Date.now() + TOKEN_TTL_MS;
    memoryCache = { token, expiresAtMs };
    await saveTokenToDb(token, expiresAtMs);
    return token;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Retrieves a valid cached Shiprocket bearer token (memory -> Supabase -> /auth/login).
 * Uses single-flight deduplication so concurrent requests do not spam /auth/login.
 */
export async function getShiprocketToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    if (memoryCache && isFresh(memoryCache.expiresAtMs)) {
      return memoryCache.token;
    }

    const dbCached = await readTokenFromDb();
    if (dbCached) {
      memoryCache = dbCached;
      return dbCached.token;
    }
  }

  if (!inFlightLogin) {
    inFlightLogin = loginAndFetchToken().finally(() => {
      inFlightLogin = null;
    });
  }

  return inFlightLogin;
}
