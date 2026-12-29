'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { toast } from 'sonner';
import { CircleCheck, Eye, EyeOff, Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { SalioWordmark } from '@/components/marketing/salio-wordmark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';

const ResetPasswordSchema = Yup.object({
  newPassword: Yup.string().min(8, 'Use at least 8 characters').required('New password is required'),
  confirmPassword: Yup.string()
    .oneOf([Yup.ref('newPassword')], 'Passwords do not match')
    .required('Confirm your new password'),
});

// The email link points at Better Auth's own /reset-password/:token redirect
// endpoint, not this page directly - it lands here with either ?token=<valid>
// or ?error=INVALID_TOKEN appended (see requestPasswordResetCallback in
// better-auth's password route). Wrapped in Suspense because
// useSearchParams() requires it for a page that could otherwise be
// statically prerendered.
function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const invalidToken = searchParams.get('error') === 'INVALID_TOKEN';

  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState(false);

  const formik = useFormik({
    initialValues: { newPassword: '', confirmPassword: '' },
    validationSchema: ResetPasswordSchema,
    onSubmit: async (values, helpers) => {
      if (!token) return;
      helpers.setStatus(undefined);

      const { error } = await authClient.resetPassword({
        newPassword: values.newPassword,
        token,
      });

      helpers.setSubmitting(false);

      if (error) {
        const message = error.message ?? 'Could not reset your password.';
        helpers.setStatus(message);
        toast.error('Could not reset password', { description: message });
        return;
      }

      toast.success('Password updated');
      setDone(true);
      setTimeout(() => router.push('/sign-in'), 1500);
    },
  });

  if (!token || invalidToken) {
    return (
      <div className="rounded-md border border-border bg-card p-6 text-center">
        <p className="text-body-sm text-foreground">
          This reset link is invalid or has expired.
        </p>
        <Link
          href="/forgot-password"
          className="mt-4 inline-block text-body-sm font-medium text-foreground underline underline-offset-4"
        >
          Request a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-md border border-border bg-card p-6 text-center">
        <CircleCheck className="size-8 text-[var(--brand-accent)]" strokeWidth={1.75} />
        <p className="text-body-sm text-foreground">
          Password updated — taking you to log in…
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-border bg-card p-6">
      <form onSubmit={formik.handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="newPassword" className="text-body-xs font-medium text-foreground">
            New password
          </label>
          <InputGroup className="h-11">
            <InputGroupInput
              id="newPassword"
              name="newPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={formik.values.newPassword}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              aria-invalid={formik.touched.newPassword && Boolean(formik.errors.newPassword)}
              aria-describedby={
                formik.touched.newPassword && formik.errors.newPassword ? 'newPassword-error' : undefined
              }
              disabled={formik.isSubmitting}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                type="button"
                size="icon-sm"
                className="size-9"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {formik.touched.newPassword && formik.errors.newPassword && (
            <p id="newPassword-error" className="text-caption text-[var(--toast-error-text)]">
              {formik.errors.newPassword}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="confirmPassword" className="text-body-xs font-medium text-foreground">
            Confirm new password
          </label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            className="h-11"
            value={formik.values.confirmPassword}
            onChange={formik.handleChange}
            onBlur={formik.handleBlur}
            aria-invalid={formik.touched.confirmPassword && Boolean(formik.errors.confirmPassword)}
            aria-describedby={
              formik.touched.confirmPassword && formik.errors.confirmPassword
                ? 'confirmPassword-error'
                : undefined
            }
            disabled={formik.isSubmitting}
          />
          {formik.touched.confirmPassword && formik.errors.confirmPassword && (
            <p id="confirmPassword-error" className="text-caption text-[var(--toast-error-text)]">
              {formik.errors.confirmPassword}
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
              Updating…
            </>
          ) : (
            'Update password'
          )}
        </Button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <Link href="/">
            <SalioWordmark size="lg" />
          </Link>
          <h1 className="mt-6 text-body-xl font-semibold text-foreground">Set a new password</h1>
          <p className="mt-1 text-body-sm text-muted-foreground">
            Choose a new password for your Salio account.
          </p>
        </div>

        <div className="mt-8">
          <Suspense fallback={null}>
            <ResetPasswordForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
