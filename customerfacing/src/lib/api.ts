import { toast } from 'sonner';
import { authClient } from './auth-client';
import { NextResponse } from 'next/server';

const API_URL = process.env.NEXT_PUBLIC_API_URL!;
const REFRESH_MARGIN_MS = 60_000;

let cached: { token: string; expiresAt: number } | null = null;

async function getBusinessApiToken(): Promise<string> {
  if (cached && cached.expiresAt - REFRESH_MARGIN_MS > Date.now()) {
    return cached.token;
  }

  const { data, error } = await authClient.$fetch<{ token: string }>('/token');
  if (error || !data?.token) {
    NextResponse.redirect(new URL('/sign-in', window.location.href));
    return Promise.reject(new Error('Failed to fetch business API token'));
  }

  const payload = JSON.parse(atob(data.token.split('.')[1])) as { exp: number };
  cached = { token: data.token, expiresAt: payload.exp * 1000 };
  return cached.token;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getBusinessApiToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
      Authorization: `Bearer ${token}`,
    },
  });

  void response
    .clone()
    .json()
    .then((body) => {
      if (body?.data?.tokenRefreshRequired === true) {
        clearCachedBusinessToken();
        toast.warning('Your access changed', { description: 'Refreshing your session.' });
      }
    })
    .catch(() => {});

  return response;
}

export function clearCachedBusinessToken() {
  cached = null;
}
