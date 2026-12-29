'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { toast } from 'sonner';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { signIn } from '@/lib/auth-client';
import { SalioWordmark } from '@/components/marketing/salio-wordmark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';

const SignInSchema = Yup.object({
  email: Yup.string().trim().email('Enter a valid email address').required('Email is required'),
  password: Yup.string().required('Password is required'),
});

export default function SignInPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);

  const formik = useFormik({
    initialValues: { email: '', password: '' },
    validationSchema: SignInSchema,
    onSubmit: async (values, helpers) => {
      helpers.setStatus(undefined);

      const { error } = await signIn.email({
        email: values.email,
        password: values.password,
      });

      if (error) {
        const message = error.message ?? 'Check your email and password and try again.';
        helpers.setStatus(message);
        toast.error('Could not sign in', { description: message });
        helpers.setSubmitting(false);
        return;
      }

      router.push('/me');
    },
  });

  return (
    <main className="flex flex-1 items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <Link href="/">
            <SalioWordmark size="lg" />
          </Link>
          <h1 className="mt-6 text-body-xl font-semibold text-foreground">Welcome back</h1>
          <p className="mt-1 text-body-sm text-muted-foreground">Log in to your Salio account</p>
        </div>

        <div className="mt-8 rounded-md border border-border bg-card p-6">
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

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-body-xs font-medium text-foreground">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-caption font-medium text-muted-foreground hover:text-foreground"
                >
                  Forgot password?
                </Link>
              </div>
              <InputGroup className="h-11">
                <InputGroupInput
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={formik.values.password}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  aria-invalid={formik.touched.password && Boolean(formik.errors.password)}
                  aria-describedby={
                    formik.touched.password && formik.errors.password ? 'password-error' : undefined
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
              {formik.touched.password && formik.errors.password && (
                <p id="password-error" className="text-caption text-[var(--toast-error-text)]">
                  {formik.errors.password}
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
                  Signing in…
                </>
              ) : (
                'Log in'
              )}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-body-sm text-muted-foreground">
          New to Salio? Ask your shop owner or admin to set up your account.
        </p>
      </div>
    </main>
  );
}
