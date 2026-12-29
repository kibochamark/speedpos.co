import 'server-only';
import { betterAuth } from 'better-auth';
import { Pool } from 'pg';
import { jwt, bearer } from 'better-auth/plugins';
import { resolveClaimsRemote } from './resolve-claims-remote';
import { sendEmail, resetPasswordEmailHtml } from './email';

// Better Auth is mounted here, not in speedposservice: this app is the
// identity provider/issuer; speedposservice is a pure resource server that
// verifies what we sign (see its TokenVerifierService, which points at
// this app's /api/auth/jwks).
//
// Passing a raw pg.Pool lets Better Auth use its own Kysely-based Postgres
// adapter directly - no Prisma needed in this app. It talks to the SAME
// five tables (user/account/session/verification/jwks) that already exist
// in the shared Postgres, originally created by speedposservice's Prisma
// migration. Nothing here ever runs a migration against them - they're not
// re-created, only read and written.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export const auth = betterAuth({
  database: pool,
  secret: process.env.BETTER_AUTH_SECRET!,
  baseURL: process.env.BETTER_AUTH_URL!,
  emailAndPassword: {
    enabled: true,
    // `url` already points at Better Auth's own /reset-password/:token
    // redirect endpoint (baked with our resetPasswordTokenExpiresIn and a
    // callbackURL back to our own /reset-password page) - we just forward
    // it, we don't construct anything ourselves. Better Auth's route
    // handler wraps this whole call in runInBackgroundOrAwait, which is
    // where the "don't let a slow email send leak whether this address has
    // an account" concern is actually handled - we can just await normally.
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: 'Reset your SpeedPOS password',
        html: resetPasswordEmailHtml(url),
        text: `Reset your password: ${url}\n\nIf you didn't request this, you can ignore this email.`,
      });
    },
    onPasswordReset: async ({ user }) => {
      console.log(`Password for ${user.email} was reset.`);
    },
  },
  // Must match the fields already present on the shared `user`/`session`
  // tables exactly (name, type, nullability) - these were declared on the
  // speedposservice side originally; this is the mirror.
  user: {
    additionalFields: {
      phone: {
        type: 'string',
        required: false,
      },
      status: {
        type: 'string',
        required: false,
        defaultValue: 'ACTIVE',
      },
    },
  },
  session: {
    additionalFields: {
      activeCompanyId: {
        type: 'string',
        required: false,
      },
      activeShopId: {
        type: 'string',
        required: false,
      },
    },
  },
  plugins: [
    jwt({
      jwt: {
        // The one seam between "Better Auth knows who signed in" and
        // "here's what they're allowed to do" - see resolveClaimsRemote.
        // Permission logic lives in speedposservice, next to the RBAC
        // tables; this call is the only place that crosses the boundary.
        definePayload: async ({ user, session }) => {
          const resolved = await resolveClaimsRemote(user.id, session?.activeCompanyId ?? null);
          return {
            v: 1, // bump alongside speedposservice's CLAIMS_VERSION if this shape ever changes
            sub: user.id,
            email: user.email,
            membershipId: resolved.membershipId,
            companyId: resolved.companyId,
            allShops: resolved.allShops,
            role: resolved.role,
            shopIds: resolved.shopIds,
            activeShopId: session?.activeShopId ?? undefined,
            permissions: resolved.permissions,
            companySuspended: resolved.companySuspended,
          };
        },
        expirationTime: '15m',
      },
    }),
    bearer(),
  ],
});

