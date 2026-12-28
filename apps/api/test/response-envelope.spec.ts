import { BadRequestException, ExecutionContext, HttpException, Logger } from '@nestjs/common';
import { firstValueFrom, of, throwError } from 'rxjs';
import { AllExceptionsFilter } from '../src/shared/presentation/filters/all-exceptions.filter';
import { ResponseInterceptor } from '../src/shared/presentation/interceptors/response.interceptor';
import { AppError } from '../src/shared/domain/errors/app.error';
import { ErrorCode } from '../src/shared/domain/errors/error-codes';
import { PaginatedResult } from '../src/shared/domain/types/api-response';
import { validateEnv } from '../src/shared/infrastructure/config/env.validation';

describe('ResponseInterceptor', () => {
  const interceptor = new ResponseInterceptor();
  const context = {} as ExecutionContext;

  it('wraps plain data in { success: true, data }', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(context, { handle: () => of({ status: 'ok' }) }),
    );
    expect(result).toEqual({ success: true, data: { status: 'ok' } });
  });

  it('adds meta only for paginated results', async () => {
    const meta = { page: 1, limit: 20, total: 87, totalPages: 5 };
    const result = await firstValueFrom(
      interceptor.intercept(context, { handle: () => of(new PaginatedResult(['a'], meta)) }),
    );
    expect(result).toEqual({ success: true, data: ['a'], meta });
  });
});

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();
  let status: number;
  let body: unknown;
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({
        status: (value: number) => {
          status = value;
          return { json: (payload: unknown) => { body = payload; } };
        },
      }),
    }),
  } as never;

  it('maps AppError to status, code, Arabic message and details', () => {
    filter.catch(
      new AppError(ErrorCode.CREDIT_LIMIT_EXCEEDED, 'تجاوزت سقف الدين المتاح', { availableSyp: 120000 }),
      host,
    );

    expect(status).toBe(409);
    expect(body).toEqual({
      success: false,
      error: {
        code: ErrorCode.CREDIT_LIMIT_EXCEEDED,
        message: 'تجاوزت سقف الدين المتاح',
        details: { availableSyp: 120000 },
      },
    });
  });

  it('maps unknown exceptions to INTERNAL_ERROR without leaking internals', () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    filter.catch(new Error('secret database details'), host);

    expect(status).toBe(500);
    expect(body).toEqual({
      success: false,
      error: { code: ErrorCode.INTERNAL_ERROR, message: 'حدث خطأ غير متوقع' },
    });
  });

  it('respects an explicit contract code on an HttpException', () => {
    filter.catch(
      new BadRequestException({ code: ErrorCode.OTP_EXPIRED, details: { resendAfterSeconds: 60 } }),
      host,
    );

    expect(status).toBe(400);
    expect(body).toEqual({
      success: false,
      error: {
        code: ErrorCode.OTP_EXPIRED,
        message: 'انتهت صلاحية رمز التحقق',
        details: { resendAfterSeconds: 60 },
      },
    });
  });

  it('maps generic HttpException statuses to contract codes', () => {
    filter.catch(new HttpException('rate', 429), host);

    expect(status).toBe(429);
    expect(body).toEqual({
      success: false,
      error: { code: ErrorCode.RATE_LIMITED, message: 'تم تجاوز حد الطلبات، يرجى المحاولة لاحقاً' },
    });
  });
});

describe('validateEnv', () => {
  it('requires DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow('DATABASE_URL is required');
  });

  it('applies contract-safe defaults', () => {
    expect(validateEnv({ DATABASE_URL: 'postgresql://user:pass@localhost:5432/db' })).toEqual({
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      PORT: 3000,
      NODE_ENV: 'development',
      APP_VERSION: '0.1.0',
      CORS_ORIGIN: 'http://localhost:3000',
      JWT_ACCESS_SECRET: 'dev-only-change-me',
      JWT_ACCESS_TTL_SECONDS: 900,
      JWT_REFRESH_TTL_DAYS: 30,
      OTP_FIXED_CODE: '123456',
      OTP_TTL_SECONDS: 300,
      OTP_RESEND_SECONDS: 60,
    });
  });

  it('requires explicit CORS_ORIGIN and a strong JWT secret in staging', () => {
    const base = {
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      NODE_ENV: 'staging',
    };
    expect(() => validateEnv(base)).toThrow('CORS_ORIGIN');

    expect(() =>
      validateEnv({ ...base, CORS_ORIGIN: 'https://staging.example.com', JWT_ACCESS_SECRET: 'dev-only-change-me' }),
    ).toThrow('JWT_ACCESS_SECRET');

    const valid = validateEnv({
      ...base,
      CORS_ORIGIN: 'https://staging.example.com',
      JWT_ACCESS_SECRET: 'staging-secret-at-least-32-characters-long',
    });
    expect(valid.NODE_ENV).toBe('staging');
    expect(valid.OTP_FIXED_CODE).toBe('123456');
  });

  it('rejects the fixed OTP code in production', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        NODE_ENV: 'production',
        CORS_ORIGIN: 'https://app.example.com',
        JWT_ACCESS_SECRET: 'production-secret-at-least-32-characters',
      }),
    ).toThrow('Fixed OTP 123456');
  });
});
