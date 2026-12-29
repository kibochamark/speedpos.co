'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { toast } from 'sonner';
import { ArrowLeft, Loader2, MailCheck } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { SalioWordmark } from '@/components/marketing/salio-wordmark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const ForgotPasswordSchema = Yup.object({
  email: Yup.string().trim().email('Enter a valid email address').required('Email is required'),
});

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);

  const formik = useFormik({
    initialValues: { email: '' },
    validationSchema: ForgotPasswordSchema,
    onSubmit: async (values, helpers) => {
      helpers.setStatus(undefined);

      const { error } = await authClient.requestPasswordReset({
        email: values.email,
        redirectTo: `${window.location.origin}/reset-password`,
      });

      helpers.setSubmitting(false);

      if (error) {
        const message = error.message ?? 'Something went wrong. Try again in a moment.';
        helpers.setStatus(message);
        toast.error('Could not send reset link', { description: message });
        return;
      }

      // Better Auth returns the same 200 whether or not the email exists
      // (its own timing-attack mitigation) - the UI reflects that by
      // always showing the same confirmation, rather than branching on
      // data we're not given anyway.
      toast.success('Check your email', {
        description: 'If an account exists, a reset link is on its way.',
      });
      setSent(true);
    },
  });

  return (
    <main className="flex flex-1 items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <Link href="/">
            <SalioWordmark size="lg" />
          </Link>
          <h1 className="mt-6 text-body-xl font-semibold text-foreground">Forgot your password?</h1>
          <p className="mt-1 text-body-sm text-muted-foreground">
            We&apos;ll email you a link to set a new one.
          </p>
        </div>

        <div className="mt-8 rounded-md border border-border bg-card p-6">
          {sent ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <MailCheck className="size-8 text-[var(--brand-accent)]" strokeWidth={1.75} />
              <p className="text-body-sm text-foreground">
                If an account exists for <strong>{formik.values.email}</strong>, check your email
                for a password reset link.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="text-body-sm font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground"
              >
                Wrong email? Try again
              </button>
            </div>
          ) : (
            <form onSubmit={formik.handleSubmit} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="email" className="text-body-xs font-medium text-foreground">
                  Email
                </label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="you@shop.co.ke"
                  className="h-11"
                  value={formik.values.email}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  aria-invalid={formik.touched.email && Boolean(formik.errors.email)}
                  aria-describedby={formik.touched.email && formik.errors.email ? 'email-error' : undefined}
                  disabled={formik.isSubmitting}
                />
                {formik.touched.email && formik.errors.email && (
                  <p id="email-error" className="text-caption text-[var(--toast-error-text)]">
                    {formik.errors.email}
                  </p>
                )}
              </div>

              {formik.status && (
                <p
                  role="alert"
                  className="rounded-md border border-[var(--toast-error-border)] bg-[var(--toast-error-bg)] px-3 py-2 text-body-xs text-[var(--toast-error-text)]"
                >
                  {formik.status}
                </p>
              )}

              <Button type="submit" size="xl" className="w-full" disabled={formik.isSubmitting}>
                {formik.isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Sending…
                  </>
                ) : (
                  'Send reset link'
                )}
              </Button>
            </form>
          )}
        </div>

        <Link
          href="/sign-in"
          className="mt-6 flex items-center justify-center gap-1.5 text-body-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to log in
        </Link>
      </div>
    </main>
  );
}
