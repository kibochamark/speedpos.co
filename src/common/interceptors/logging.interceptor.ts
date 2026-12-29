import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import type { AuthClaims } from '../../auth/claims.types';

/**
 * One log line per request: method, path, status, duration, and who (if
 * the request carries a verified token). Automatic - no controller or
 * service calls a logger just to say "a request happened".
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const { method, url } = request;
    const auth: AuthClaims | undefined = request.auth;
    const started = Date.now();

    return next.handle().pipe(
      tap({
        next: () => this.log(method, url, response.statusCode, started, auth),
        error: (err) => this.log(method, url, err.status ?? 500, started, auth),
      }),
    );
  }

  private log(method: string, url: string, statusCode: number, started: number, auth?: AuthClaims) {
    const ms = Date.now() - started;
    const who = auth?.membershipId ? ` membership=${auth.membershipId}` : '';
    this.logger.log(`${method} ${url} ${statusCode} ${ms}ms${who}`);
  }
}
