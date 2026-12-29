'use client';

import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const { error: requestError } = await authClient.requestPasswordReset({
      email,
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setSubmitting(false);
    if (requestError) {
      setError(requestError.message ?? 'Something went wrong');
      return;
    }
    // Better Auth returns the same 200 whether or not the email exists (its
    // own timing-attack mitigation) - this page reflects that by always
    // showing the same message, rather than branching on data we're not
    // given anyway.
    setSent(true);
  }

  if (sent) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <p className="max-w-sm text-center text-sm">
          If an account exists for <strong>{email}</strong>, check your email for a password
          reset link.
        </p>
      </main>
    );
  }

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold">Forgot your password?</h1>

        <div className="space-y-1">
          <label className="text-sm font-medium" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded bg-black px-3 py-2 text-white disabled:opacity-50"
        >
          {submitting ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </main>
  );
}
