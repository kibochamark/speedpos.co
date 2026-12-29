import { Injectable } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { AuthClaims } from './claims.types';

/**
 * Verifies a JWT issued by `customerfacing`'s Better Auth instance -
 * statelessly, no database hit, no call back to it per request.
 * `createRemoteJWKSet` caches the key set in memory and only re-fetches
 * `AUTH_ISSUER_URL/api/auth/jwks` when it meets a `kid` it doesn't recognise
 * (e.g. after key rotation), so steady-state verification is pure CPU
 * (signature check) plus an expiry comparison.
 *
 * `AUTH_ISSUER_URL` is deliberately a separate env var from anything about
 * this service's own entry point (`PORT`) - this service is a resource
 * server; it trusts tokens minted elsewhere.
 */
@Injectable()
export class TokenVerifierService {
  private readonly jwks = createRemoteJWKSet(
    new URL('/api/auth/jwks', process.env.AUTH_ISSUER_URL),
  );

  async verify(token: string): Promise<AuthClaims> {
    const { payload } = await jwtVerify(token, this.jwks, {
      issuer: process.env.AUTH_ISSUER_URL,
      audience: process.env.AUTH_ISSUER_URL,
    });
    // jwtVerify's return type is the generic jose JWTPayload; we trust the
    // shape because nothing but customerfacing's definePayload ever signs a
    // token against this issuer/audience pair.
    return payload as unknown as AuthClaims;
  }
}
