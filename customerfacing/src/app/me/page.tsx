'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, clearCachedBusinessToken } from '@/lib/api';
import { signOut } from '@/lib/auth-client';

// Proves the whole chain end to end:
//   sign in, same-origin, cookie session (auth-client.ts)
//   -> GET /api/auth/token, same-origin, via that cookie
//   -> GET /v1/auth/me on speedposservice, cross-origin, via Bearer JWT
//   -> PermissionsGuard verifies it against this app's JWKS and returns
//      the resolved claims (membershipId, companyId, permissions, ...)
export default function MePage() {
  const router = useRouter();
  const [claims, setClaims] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch('/v1/auth/me')
      .then(async (res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        setClaims(await res.json());
      })
      .catch((e) => setError(e.message));
  }, []);

  async function handleSignOut() {
    await signOut();
    clearCachedBusinessToken();
    router.push('/sign-in');
  }

  return (
    <main className="flex-1 p-8">
      <h1 className="mb-4 text-xl font-semibold">Who am I?</h1>

      {error && (
        <p className="text-sm text-red-600">
          {error} - <a className="underline" href="/sign-in">sign in</a> first.
        </p>
      )}

      {claims && (
        <pre className="overflow-auto rounded  p-4 text-sm">
          {JSON.stringify(claims, null, 2)}
        </pre>
      )}

      <button
        onClick={handleSignOut}
        className="mt-4 rounded border px-3 py-2 text-sm"
      >
        Sign out
      </button>
    </main>
  );
}
