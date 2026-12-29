'use client';

import { createAuthClient } from 'better-auth/react';

// Same-origin now: Better Auth is mounted inside this app
// (app/api/auth/[...all]/route.ts), so sign-in is an ordinary same-origin
// call and the session is an ordinary httpOnly cookie - no baseURL needed,
// no bearer-token-in-localStorage workaround. That workaround only ever
// existed because, at the time, sign-in was cross-origin (browser ->
// speedposservice directly). It isn't anymore.
//
// Calling speedposservice's own business API (/v1/...) is still
// cross-origin and still needs a bearer token - see lib/api.ts, which is
// unaffected by this change.
export const authClient = createAuthClient();

export const { useSession, signIn, signOut } = authClient;
