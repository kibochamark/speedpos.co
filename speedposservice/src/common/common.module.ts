import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { ResponseInterceptor } from './interceptors/response.interceptor';
import { CommonService } from './common.service';

/**
 * App-wide plumbing: the error contract and the success contract apply to
 * every controller automatically, present and future. Request logging used
 * to be a third interceptor here (LoggingInterceptor) - removed in favor of
 * pino-http's own per-request log line (wired in app.module.ts via
 * nestjs-pino's LoggerModule), which does the identical job in a
 * structured, JSON-queryable form instead of a flat string. See the schema
 * plan's "Logging, auditing & response/error contracts" for the reasoning.
 */
@Global()
@Module({
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    CommonService,
  ],
  exports: [CommonService],
})
export class CommonModule {}
