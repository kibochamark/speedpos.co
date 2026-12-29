import { authClient } from './auth-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL!;

// Mint a replacement a minute before the current one actually expires,
// rather than racing the backend's own `jwtVerify` exp check.
const REFRESH_MARGIN_MS = 60_000;

let cached: { token: string; expiresAt: number } | null = null;

async function getBusinessApiToken(): Promise<string> {
  if (cached && cached.expiresAt - REFRESH_MARGIN_MS > Date.now()) {
    return cached.token;
  }

  // Same-origin call (Better Auth is mounted in this app) - the browser
  // sends the session cookie automatically, no token handling needed here.
  const { data, error } = await authClient.$fetch<{ token: string }>('/token');
  if (error || !data?.token) {
    throw new Error('Not authenticated - sign in first');
  }

  // Read the JWT's own `exp` claim rather than hardcoding "15 minutes", so
  // this stays correct if speedposservice's expirationTime setting changes.
  // (Decoding only - no signature check needed here; speedposservice
  // verifies the signature on every call anyway.)
  const payload = JSON.parse(atob(data.token.split('.')[1])) as { exp: number };
  cached = { token: data.token, expiresAt: payload.exp * 1000 };
  return cached.token;
}

/**
 * Calls one of speedposservice's versioned business endpoints
 * (e.g. apiFetch('/v1/auth/me')). This hop is cross-origin, so it attaches
 * a fresh short-lived JWT as a Bearer token - this is the token
 * PermissionsGuard verifies on the backend, completely separately from the
 * session cookie this app manages for itself.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getBusinessApiToken();
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
      Authorization: `Bearer ${token}`,
    },
  });
}

/** Call after sign-out so a stale cached JWT isn't reused in this tab. */
export function clearCachedBusinessToken() {
  cached = null;
}
