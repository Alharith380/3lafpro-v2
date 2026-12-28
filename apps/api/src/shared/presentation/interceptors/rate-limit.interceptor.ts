import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'crypto';
import { Request } from 'express';
import { Observable } from 'rxjs';
import { AppError } from '../../domain/errors/app.error';
import { ErrorCode } from '../../domain/errors/error-codes';
import { RATE_LIMIT_KEY, RateLimitOptions } from '../decorators/rate-limit.decorator';

interface Bucket {
  count: number;
  resetAt: number;
}

const MAX_BUCKETS = 10000;

@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) return next.handle();

    const request = context.switchToHttp().getRequest<Request>();
    const ip = request.ip ?? 'unknown';
    const phone = typeof request.body?.phone === 'string' ? request.body.phone : '';
    const auth = request.header('authorization') ?? '';
    const refreshToken = typeof request.body?.refreshToken === 'string' ? request.body.refreshToken : '';
    // Scope by identity/token when available so one client cannot exhaust a shared proxy IP bucket.
    const subject = phone
      ? this.fingerprint(`${ip}:phone:${phone}`)
      : auth
        ? this.fingerprint(`${ip}:auth:${auth}`)
        : refreshToken
          ? this.fingerprint(`${ip}:rt:${refreshToken}`)
          : this.fingerprint(ip);
    const route = `${request.method}:${request.originalUrl.split('?')[0]}`;
    const key = `${route}:${subject}`;

    if (this.buckets.size > MAX_BUCKETS) this.prune();

    const now = Date.now();
    const windowMs = options.windowSeconds * 1000;
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next.handle();
    }
    if (bucket.count >= options.max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      throw new AppError(ErrorCode.RATE_LIMITED, undefined, { resendAfterSeconds: retryAfter });
    }
    bucket.count++;
    return next.handle();
  }

  private fingerprint(value: string): string {
    return createHash('sha256').update(value).digest('hex').slice(0, 24);
  }

  private prune(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}
