import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { ResponseInterceptor } from './interceptors/response.interceptor';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { CommonService } from './common.service';

/**
 * App-wide plumbing: the error contract, the success contract, and request
 * logging - all three apply to every controller automatically, present and
 * future. See the schema plan's "Logging, auditing & response/error
 * contracts" for the reasoning.
 */
@Global()
@Module({
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    CommonService,
  ],
  exports: [CommonService],
})
export class CommonModule {}
