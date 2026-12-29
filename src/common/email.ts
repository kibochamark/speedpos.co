import { Resend } from 'resend';

// resend.dev is Resend's shared sandbox sender - works with no domain
// verification, right for a throwaway dev key. Swap for a verified domain
// alongside a real RESEND_API_KEY before production (same caveat as
// customerfacing's identical setup for password-reset email).
const FROM_ADDRESS = 'SpeedPOS <onboarding@resend.dev>';

// Constructed lazily, not at module load time: @nestjs/config's dotenv
// loading hasn't populated process.env yet when this file is first
// imported (that happens once Nest actually bootstraps the module graph).
let resend: Resend | undefined;
function getResend(): Resend {
  if (!resend) resend = new Resend(process.env.RESEND_API_KEY);
  return resend;
}

export async function sendEmail(options: { to: string; subject: string; html: string; text: string }): Promise<void> {
  const { error } = await getResend().emails.send({
    from: FROM_ADDRESS,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
  });
  if (error) {
    // Logged, not thrown - a flaky email send shouldn't fail the invite
    // itself (the invitation row and its token already exist either way).
    console.error('Resend send failed:', error);
  }
}

export function inviteEmailHtml(companyName: string, roleName: string, acceptUrl: string): string {
  return `
    <p>You've been invited to join <strong>${companyName}</strong> on SpeedPOS as <strong>${roleName}</strong>.</p>
    <p><a href="${acceptUrl}">Accept the invitation</a></p>
    <p>This link expires in 7 days. If you weren't expecting this, you can ignore this email.</p>
  `.trim();
}
