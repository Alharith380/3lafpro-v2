import { SetMetadata } from '@nestjs/common';

export interface RateLimitOptions {
  windowSeconds: number;
  max: number;
}

export const RATE_LIMIT_KEY = 'rate_limit';

export function RateLimit(options: RateLimitOptions): MethodDecorator & ClassDecorator {
  return SetMetadata(RATE_LIMIT_KEY, options);
}
