import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface SignUpResult {
    ok: boolean;
    userId?: string;
}

/**
 * Calls customerfacing's one internal endpoint (/api/internal/create-user)
 * for privileged user creation - not the public /api/auth/* routes. Those
 * carry Better Auth's origin/CSRF protection, built for browser clients;
 * a server-to-server caller isn't one, so it uses a dedicated,
 * secret-gated route instead (same INTERNAL_API_SECRET already shared
 * with the reverse direction, /internal/resolve-claims).
 */
@Injectable()
export class CommonService {

    private readonly BASE_URL;
    private readonly PLATFORM_ADMIN_SECRET;
    constructor(private readonly config: ConfigService) {
        this.BASE_URL = this.config.get('FRONTEND_URL');
        this.PLATFORM_ADMIN_SECRET = this.config.getOrThrow<string>('PLATFORM_ADMIN_SECRET');
    }

    async signUpUser(email: string, password: string, name: string): Promise<SignUpResult> {
        const res = await fetch(`${this.BASE_URL}/api/internal/create-user`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-platform-admin-secret': this.PLATFORM_ADMIN_SECRET },
            body: JSON.stringify({ email, password, name }),
        });
        if (!res.ok) return { ok: false };

        const body = (await res.json()) as { ok: boolean; userId?: string };
        return body;
    }

    async requestPasswordReset(email: string, redirectTo: string): Promise<void> {
        // Folded into the same internal call as sign-up when creating a
        // brand-new user (see PlatformCompaniesController) - this standalone
        // method stays for any caller that only needs the reset, not a new
        // user. Still routed through the internal endpoint, same reasoning.
        await fetch(`${this.BASE_URL}/api/internal/create-user`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-platform-admin-secret': this.PLATFORM_ADMIN_SECRET },
            body: JSON.stringify({ passwordResetOnly: true, email, redirectTo }),
        });
    }
}
