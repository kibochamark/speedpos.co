import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { auth } from '@/lib/auth';

/**
 * Server-to-server only: speedposservice's platform-admin tenant-creation
 * flow calls this to create a Better Auth user and (optionally) trigger a
 * password-reset email 
 */
export async function POST(request: NextRequest) {
  const provided = request.headers.get('x-platform-admin-secret');
  const expected = process.env.PLATFORM_ADMIN_SECRET!;
  if (!expected || !provided || !isEqual(provided, expected)) {
    return NextResponse.json({ ok: false, message: 'Invalid internal secret' }, { status: 401 });
  }

  const body = await request.json();

  if (body.passwordResetOnly) {
    await auth.api.requestPasswordReset({ body: { email: body.email, redirectTo: body.redirectTo } });
    return NextResponse.json({ ok: true });
  }

  const { email, password, name, passwordResetRedirectTo } = body;

  let userId: string | undefined;
  try {
    const result = await auth.api.signUpEmail({ body: { email, password, name } });
    userId = result.user.id;
  } catch {
    // Most commonly: the email already exists. speedposservice falls back
    // to looking the user up itself when ok is false - that's expected,
    // not an error worth surfacing here.
    return NextResponse.json({ ok: false });
  }

  if (passwordResetRedirectTo) {
    await auth.api.requestPasswordReset({ body: { email, redirectTo: passwordResetRedirectTo } });
  }

  return NextResponse.json({ ok: true, userId });
}

function isEqual(provided: string, expected: string): boolean {
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
