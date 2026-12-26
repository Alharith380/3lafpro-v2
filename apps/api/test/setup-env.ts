process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/3lafpro_test';
process.env.JWT_ACCESS_SECRET ??= 'test-secret';
process.env.JWT_ACCESS_TTL_SECONDS ??= '900';
process.env.JWT_REFRESH_TTL_DAYS ??= '30';
process.env.OTP_FIXED_CODE ??= '123456';
process.env.OTP_TTL_SECONDS ??= '300';
process.env.OTP_RESEND_SECONDS ??= '60';
