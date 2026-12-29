'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { authClient } from '@/lib/auth-client';

// The email link points at Better Auth's own /reset-password/:token
// redirect endpoint, not this page directly - it lands here with either
// ?token=<valid> or ?error=INVALID_TOKEN appended (see
// requestPasswordResetCallback in better-auth's password route). Wrapped in
// Suspense because useSearchParams() requires it for a page that could
// otherwise be statically prerendered.
function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const urlError = searchParams.get('error');

  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(
    urlError === 'INVALID_TOKEN' ? 'This reset link is invalid or has expired.' : null,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setError(null);

    const { error: resetError } = await authClient.resetPassword({ newPassword, token });

    setSubmitting(false);
    if (resetError) {
      setError(resetError.message ?? 'Could not reset password');
      return;
    }
    setDone(true);
    setTimeout(() => router.push('/sign-in'), 1500);
  }

  if (!token) {
    return (
      <p className="max-w-sm text-sm text-red-600">
        {error ?? 'Missing reset token.'} -{' '}
        <a className="underline" href="/forgot-password">
          request a new link
        </a>
        .
      </p>
    );
  }

  if (done) {
    return <p className="text-sm">Password updated - redirecting to sign in…</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">Set a new password</h1>

      <div className="space-y-1">
        <label className="text-sm font-medium" htmlFor="newPassword">
          New password
        </label>
        <input
          id="newPassword"
          type="password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full rounded border px-3 py-2"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded bg-black px-3 py-2 text-white disabled:opacity-50"
      >
        {submitting ? 'Updating…' : 'Update password'}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
