import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { HealthController } from './http/health.controller';
import { IdempotencyInterceptor } from './interceptors/idempotency.interceptor';
import { RateLimitInterceptor } from './interceptors/rate-limit.interceptor';
import { ResponseInterceptor } from './interceptors/response.interceptor';

@Module({
  controllers: [HealthController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: RateLimitInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class SharedPresentationModule {}
