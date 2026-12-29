import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';

/**
 * Every successful response looks the same: { data: T } for a single
 * resource, or { data: T[], total, skip, take } for a list (services build
 * the list shape themselves - detected here by the presence of `data`, and
 * passed through unchanged). Controllers just return their result; nothing
 * wraps the envelope by hand.
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((result) => {
        // A 204 must have no body at all (e.g. DELETE endpoints).
        if (context.switchToHttp().getResponse().statusCode === 204) return undefined;
        if (result && typeof result === 'object' && 'data' in result) return result;
        return { data: result };
      }),
    );
  }
}
