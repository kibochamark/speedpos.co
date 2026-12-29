import { randomBytes, createHash } from 'crypto';

/** A fresh raw token (goes in the email link, never stored) and its hash (what's actually stored, as Invitation.tokenHash). */
export function generateInviteToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString('base64url');
  return { rawToken, tokenHash: hashInviteToken(rawToken) };
}

export function hashInviteToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

/** A one-off credential for an admin-created employee - handed back in the API response exactly once, never stored or logged in plaintext. */
export function generateTemporaryPassword(): string {
  return randomBytes(12).toString('base64url');
}
