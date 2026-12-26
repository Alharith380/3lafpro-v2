export interface ApiEnv {
  DATABASE_URL: string;
  PORT: number;
  NODE_ENV: string;
  APP_VERSION: string;
  CORS_ORIGIN: string;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL_SECONDS: number;
  JWT_REFRESH_TTL_DAYS: number;
  OTP_FIXED_CODE: string;
  OTP_TTL_SECONDS: number;
  OTP_RESEND_SECONDS: number;
}

export function validateEnv(config: Record<string, unknown>): ApiEnv {
  const databaseUrl = config.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || databaseUrl.trim().length === 0) {
    throw new Error('DATABASE_URL is required');
  }

  const port = Number(config.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  const accessTtl = Number(config.JWT_ACCESS_TTL_SECONDS ?? 900);
  if (!Number.isInteger(accessTtl) || accessTtl < 60) {
    throw new Error('JWT_ACCESS_TTL_SECONDS must be an integer >= 60');
  }

  const refreshTtlDays = Number(config.JWT_REFRESH_TTL_DAYS ?? 30);
  if (!Number.isInteger(refreshTtlDays) || refreshTtlDays < 1) {
    throw new Error('JWT_REFRESH_TTL_DAYS must be an integer >= 1');
  }

  const otpTtl = Number(config.OTP_TTL_SECONDS ?? 300);
  const otpResend = Number(config.OTP_RESEND_SECONDS ?? 60);
  const nodeEnv = typeof config.NODE_ENV === 'string' ? config.NODE_ENV : 'development';
  const deployedEnv = nodeEnv === 'staging' || nodeEnv === 'production';

  const corsOrigin =
    typeof config.CORS_ORIGIN === 'string' && config.CORS_ORIGIN.trim().length > 0
      ? config.CORS_ORIGIN.trim()
      : 'http://localhost:3000';
  if (deployedEnv && (corsOrigin === 'http://localhost:3000' || corsOrigin === '*')) {
    throw new Error('CORS_ORIGIN must be an explicit origin list outside local development');
  }

  const jwtSecret =
    typeof config.JWT_ACCESS_SECRET === 'string' && config.JWT_ACCESS_SECRET.trim().length > 0
      ? config.JWT_ACCESS_SECRET
      : 'dev-only-change-me';
  if (deployedEnv && (jwtSecret === 'dev-only-change-me' || jwtSecret.length < 32)) {
    throw new Error('JWT_ACCESS_SECRET must be set to a secret of at least 32 characters');
  }

  const otpFixedCode =
    typeof config.OTP_FIXED_CODE === 'string' && config.OTP_FIXED_CODE.trim().length > 0
      ? config.OTP_FIXED_CODE.trim()
      : '123456';
  if (nodeEnv === 'production' && otpFixedCode === '123456') {
    throw new Error('Fixed OTP 123456 is only allowed in Mock/Staging');
  }

  return {
    DATABASE_URL: databaseUrl,
    PORT: port,
    NODE_ENV: nodeEnv,
    APP_VERSION: typeof config.APP_VERSION === 'string' ? config.APP_VERSION : '0.1.0',
    CORS_ORIGIN: corsOrigin,
    JWT_ACCESS_SECRET: jwtSecret,
    JWT_ACCESS_TTL_SECONDS: accessTtl,
    JWT_REFRESH_TTL_DAYS: refreshTtlDays,
    OTP_FIXED_CODE: otpFixedCode,
    OTP_TTL_SECONDS: Number.isInteger(otpTtl) && otpTtl >= 30 ? otpTtl : 300,
    OTP_RESEND_SECONDS: Number.isInteger(otpResend) && otpResend >= 10 ? otpResend : 60,
  };
}
