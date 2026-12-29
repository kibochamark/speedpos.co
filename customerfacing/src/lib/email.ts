import 'server-only';
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

// resend.dev is Resend's shared sandbox sender - it works with no DNS/domain
// verification, which is exactly right for a throwaway dev API key. Once
// RESEND_API_KEY is swapped for a real one, this must become a verified
// domain's address too, or sends will be rejected.
const FROM_ADDRESS = 'SpeedPOS <onboarding@resend.dev>';

export async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const { error } = await resend.emails.send({
    from: FROM_ADDRESS,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
  });

  // Logged, not thrown. Better Auth's own route handler wraps whatever we
  // return here in `runInBackgroundOrAwait` (its own timing-attack
  // mitigation for /request-password-reset - that endpoint always responds
  // the same way whether or not the email exists); throwing from here would
  // just become an unhandled rejection in the cases where Better Auth
  // chooses not to await it.
  if (error) {
    console.error('Resend send failed:', error);
  }
}

export function resetPasswordEmailHtml(url: string): string {
  return `
    <p>Someone requested a password reset for your SpeedPOS account.</p>
    <p><a href="${url}">Reset your password</a></p>
    <p>This link expires in 1 hour. If you didn't request this, you can ignore this email.</p>
  `.trim();
}
