import {
  Body,
  Controller,
  Get,
  INestApplication,
  Post,
  Roles as _Unused,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { SwaggerModule } from '@nestjs/swagger';
import { sign } from 'jsonwebtoken';
import { createHash } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureHttpApp } from '../src/bootstrap/http-setup';
import { setupSwagger } from '../src/bootstrap/swagger.setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AppError } from '../src/shared/domain/errors/app.error';
import { ErrorCode } from '../src/shared/domain/errors/error-codes';
import { Role } from '../src/shared/domain/enums/roles.enum';
import { AccessTokenService } from '../src/shared/infrastructure/security/access-token.service';
import { OtpCodeHasher } from '../src/shared/infrastructure/security/otp-code.hasher';
import { validateEnv } from '../src/shared/infrastructure/config/env.validation';
import { CurrentUser } from '../src/shared/presentation/decorators/current-user.decorator';
import { Idempotent } from '../src/shared/presentation/decorators/idempotent.decorator';
import { Roles } from '../src/shared/presentation/decorators/roles.decorator';
import { AuthUser } from '../src/shared/domain/types/auth-user';
import { BcryptPasswordHasher } from '../src/features/auth/infrastructure/providers/bcrypt-password.hasher';
import { InMemoryPrisma } from './in-memory-prisma';

@Controller('_audit')
class AuditController {
  calls = 0;
  flakyCalls = 0;

  @Roles(Role.ADMIN)
  @Get('admin')
  admin() {
    return { admin: true };
  }

  @Post('money')
  @Idempotent()
  money(@Body() body: { amountSyp: number }, @CurrentUser() user: AuthUser) {
    this.calls++;
    return { amountSyp: body.amountSyp, userId: user.id };
  }

  @Post('flaky')
  @Idempotent()
  flaky() {
    this.flakyCalls++;
    if (this.flakyCalls === 1) throw new AppError(ErrorCode.INTERNAL_ERROR);
    return { recovered: true };
  }
}

function registerBody(suffix: string, overrides: Record<string, unknown> = {}) {
  return {
    role: Role.FARMER,
    fullName: 'مستخدم اختبار',
    phone: `+9639331${suffix}`,
    email: `user${suffix}@example.com`,
    password: 'StrongPass1',
    region: 'ريف دمشق',
    nationalId: `ID${suffix}90`,
    deviceId: `device-${suffix}`,
    ...overrides,
  };
}

async function createHarness() {
  const db = new InMemoryPrisma();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [AuditController],
  })
    .overrideProvider(PrismaService)
    .useValue(db)
    .compile();

  const app = moduleRef.createNestApplication();
  configureHttpApp(app);
  await app.init();

  return {
    app,
    db,
    tokens: app.get(AccessTokenService),
    audit: app.get(AuditController),
    http: () => request(app.getHttpServer()),
  };
}

type Harness = Awaited<ReturnType<typeof createHarness>>;

async function registerAndActivate(
  ctx: Harness,
  suffix: string,
  password = 'StrongPass1',
): Promise<{ body: ReturnType<typeof registerBody>; accessToken: string; refreshToken: string; userId: string }> {
  const body = registerBody(suffix, { password });
  await ctx.http().post('/api/v1/auth/register').send(body).expect(201);
  const verified = await ctx.http()
    .post('/api/v1/auth/otp/verify')
    .send({ phone: body.phone, code: '123456', purpose: 'REGISTER' })
    .expect(200);
  return {
    body,
    accessToken: verified.body.data.accessToken,
    refreshToken: verified.body.data.refreshToken,
    userId: verified.body.data.user.id,
  };
}

jest.setTimeout(30000);

describe('Sprint 1 adversarial security audit', () => {
  let ctx: Harness;

  beforeEach(async () => {
    ctx = await createHarness();
  });

  afterEach(async () => {
    await ctx.app.close();
  });

  const http = () => ctx.http();

  describe('OTP brute-force, replay and binding', () => {
    it('locks the OTP after 5 failed attempts even for the correct code', async () => {
      const body = registerBody('200001');
      await http().post('/api/v1/auth/register').send(body).expect(201);

      for (let i = 0; i < 5; i++) {
        const res = await http()
          .post('/api/v1/auth/otp/verify')
          .send({ phone: body.phone, code: '000000', purpose: 'REGISTER' })
          .expect(400);
        expect(res.body.error.code).toBe(ErrorCode.OTP_INVALID);
      }

      const final = await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: body.phone, code: '123456', purpose: 'REGISTER' })
        .expect(400);
      expect(final.body.error.code).toBe(ErrorCode.OTP_INVALID);
      expect(ctx.db.users[0].status).toBe('PENDING_VERIFICATION');
      expect(ctx.db.otpCodes[0].consumedAt).toBeTruthy();
    });

    it('prevents replaying a consumed OTP', async () => {
      const body = registerBody('200002');
      await http().post('/api/v1/auth/register').send(body).expect(201);

      await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: body.phone, code: '123456', purpose: 'REGISTER' })
        .expect(200);

      const replay = await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: body.phone, code: '123456', purpose: 'REGISTER' })
        .expect(400);
      expect(replay.body.error.code).toBe(ErrorCode.OTP_INVALID);
      expect(replay.body.data).toBeUndefined();
    });

    it('allows only one winner when the same OTP is verified concurrently', async () => {
      const body = registerBody('200003');
      await http().post('/api/v1/auth/register').send(body).expect(201);

      const payload = { phone: body.phone, code: '123456', purpose: 'REGISTER' };
      const [a, b] = await Promise.all([
        http().post('/api/v1/auth/otp/verify').send(payload),
        http().post('/api/v1/auth/otp/verify').send(payload),
      ]);

      expect([a.status, b.status].sort()).toEqual([200, 400]);
      const winner = a.status === 200 ? a : b;
      const loser = a.status === 400 ? a : b;
      expect(winner.body.data.accessToken).toBeDefined();
      expect(loser.body.error.code).toBe(ErrorCode.OTP_INVALID);
    });

    it('invalidates older unconsumed OTPs when a new code is issued', async () => {
      const body = registerBody('200004');
      await http().post('/api/v1/auth/register').send(body).expect(201);
      ctx.db.otpCodes[0].createdAt = new Date(Date.now() - 120_000);

      await http()
        .post('/api/v1/auth/otp/send')
        .send({ phone: body.phone, purpose: 'REGISTER' })
        .expect(200);
      expect(ctx.db.otpCodes).toHaveLength(2);
      expect(ctx.db.otpCodes[0].consumedAt).toBeTruthy();

      const oldCode = await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: body.phone, code: '123456', purpose: 'REGISTER' })
        .expect(400);
      expect(oldCode.body.error.code).toBe(ErrorCode.OTP_INVALID);

      // Issuing a fresh code recreates a valid challenge.
      ctx.db.otpCodes[1].createdAt = new Date(Date.now() - 120_000);
      await http()
        .post('/api/v1/auth/otp/send')
        .send({ phone: body.phone, purpose: 'REGISTER' })
        .expect(200);
      await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: body.phone, code: '123456', purpose: 'REGISTER' })
        .expect(200);
    });

    it('enforces resend cooldown even after the OTP was already consumed', async () => {
      const body = registerBody('200005');
      await http().post('/api/v1/auth/register').send(body).expect(201);
      await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: body.phone, code: '123456', purpose: 'REGISTER' })
        .expect(200);

      const res = await http()
        .post('/api/v1/auth/otp/send')
        .send({ phone: body.phone, purpose: 'REGISTER' })
        .expect(429);
      expect(res.body.error.code).toBe(ErrorCode.RATE_LIMITED);
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    });

    it('does not allow REGISTER OTP takeover of an ACTIVE account', async () => {
      const user = await registerAndActivate(ctx, '200006');
      ctx.db.otpCodes[0].createdAt = new Date(Date.now() - 120_000);

      await http()
        .post('/api/v1/auth/otp/send')
        .send({ phone: user.body.phone, purpose: 'REGISTER' })
        .expect(200);
      // No OTP created for an already activated account.
      expect(ctx.db.otpCodes).toHaveLength(1);

      const takeover = await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: user.body.phone, code: '123456', purpose: 'REGISTER' })
        .expect(400);
      expect(takeover.body.error.code).toBe(ErrorCode.OTP_INVALID);
      expect(ctx.db.users[0].status).toBe('ACTIVE');
    });

    it('binds RESET OTPs to the requesting phone and purpose', async () => {
      const a = await registerAndActivate(ctx, '200007');
      const victim = registerBody('200008');

      await http().post('/api/v1/auth/forgot-password').send({ phone: a.body.phone }).expect(200);

      const crossPhone = await http()
        .post('/api/v1/auth/reset-password')
        .send({ phone: victim.phone, code: '123456', newPassword: 'HackedPass1' })
        .expect(400);
      expect(crossPhone.body.error.code).toBe(ErrorCode.OTP_INVALID);

      const wrongPurpose = await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: a.body.phone, code: '123456', purpose: 'REGISTER' })
        .expect(400);
      expect(wrongPurpose.body.error.code).toBe(ErrorCode.OTP_INVALID);

      await http()
        .post('/api/v1/auth/reset-password')
        .send({ phone: a.body.phone, code: '123456', newPassword: 'NewStrongPass1' })
        .expect(200);
      await http()
        .post('/api/v1/auth/login')
        .send({ phone: a.body.phone, password: 'NewStrongPass1', deviceId: a.body.deviceId })
        .expect(200);
    });

    it('revokes every active refresh session after password reset', async () => {
      const user = await registerAndActivate(ctx, '200009');
      const first = await http()
        .post('/api/v1/auth/login')
        .send({ phone: user.body.phone, password: user.body.password, deviceId: user.body.deviceId })
        .expect(200);
      const second = await http()
        .post('/api/v1/auth/login')
        .send({ phone: user.body.phone, password: user.body.password, deviceId: user.body.deviceId })
        .expect(200);

      ctx.db.otpCodes[0].createdAt = new Date(Date.now() - 120_000);
      await http().post('/api/v1/auth/forgot-password').send({ phone: user.body.phone }).expect(200);
      await http()
        .post('/api/v1/auth/reset-password')
        .send({ phone: user.body.phone, code: '123456', newPassword: 'ResetPass123' })
        .expect(200);

      for (const token of [user.refreshToken, first.body.data.refreshToken, second.body.data.refreshToken]) {
        await http().post('/api/v1/auth/refresh').send({ refreshToken: token }).expect(401);
      }
    });

    it('stores OTP as a keyed HMAC instead of a bare SHA-256 digest', async () => {
      const body = registerBody('200010');
      await http().post('/api/v1/auth/register').send(body).expect(201);

      const hasher = new OtpCodeHasher(ctx.app.get(ConfigService));
      const bareSha256 = createHash('sha256').update('123456').digest('hex');
      expect(ctx.db.otpCodes[0].codeHash).toBe(hasher.hash('123456'));
      expect(ctx.db.otpCodes[0].codeHash).not.toBe(bareSha256);
    });
  });

  describe('Access tokens and refresh-session integrity', () => {
    it('rejects tokens for suspended, unverified or deleted users immediately', async () => {
      const user = await registerAndActivate(ctx, '200011');
      const header = { Authorization: `Bearer ${user.accessToken}` };

      ctx.db.users[0].status = 'SUSPENDED';
      const suspended = await http().get('/api/v1/auth/me').set(header).expect(403);
      expect(suspended.body.error.code).toBe(ErrorCode.ACCOUNT_SUSPENDED);

      ctx.db.users[0].status = 'PENDING_VERIFICATION';
      const pending = await http().get('/api/v1/auth/me').set(header).expect(403);
      expect(pending.body.error.code).toBe(ErrorCode.ACCOUNT_NOT_ACTIVE);
      expect(pending.body.error.details.status).toBe('PENDING_VERIFICATION');

      ctx.db.users.length = 0;
      const deleted = await http().get('/api/v1/auth/me').set(header).expect(401);
      expect(deleted.body.error.code).toBe(ErrorCode.UNAUTHORIZED);
    });

    it('ignores a forged role claim inside a validly signed access token', async () => {
      const user = await registerAndActivate(ctx, '200012');
      const forged = ctx.tokens.sign({ id: user.userId, role: Role.ADMIN });

      const res = await http()
        .get('/api/v1/_audit/admin')
        .set('Authorization', `Bearer ${forged}`)
        .expect(403);
      expect(res.body.error.code).toBe(ErrorCode.FORBIDDEN);
    });

    it('revokes the whole refresh family on token reuse', async () => {
      const user = await registerAndActivate(ctx, '200013');
      const rotated = await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: user.refreshToken })
        .expect(200);

      const reuse = await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: user.refreshToken })
        .expect(401);
      expect(reuse.body.error.code).toBe(ErrorCode.UNAUTHORIZED);

      const child = await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: rotated.body.data.refreshToken })
        .expect(401);
      expect(child.body.error.code).toBe(ErrorCode.UNAUTHORIZED);
    });

    it('allows only one winner in a concurrent refresh rotation race', async () => {
      const user = await registerAndActivate(ctx, '200014');
      const [a, b] = await Promise.all([
        http().post('/api/v1/auth/refresh').send({ refreshToken: user.refreshToken }),
        http().post('/api/v1/auth/refresh').send({ refreshToken: user.refreshToken }),
      ]);

      expect([a.status, b.status].sort()).toEqual([200, 401]);
      const winner = a.status === 200 ? a : b;
      await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: winner.body.data.refreshToken })
        .expect(200);
    });

    it('prevents logout from revoking another user’s refresh token', async () => {
      const a = await registerAndActivate(ctx, '200015');
      const b = await registerAndActivate(ctx, '200016');

      const forbidden = await http()
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${a.accessToken}`)
        .send({ refreshToken: b.refreshToken })
        .expect(401);
      expect(forbidden.body.error.code).toBe(ErrorCode.UNAUTHORIZED);

      await http().post('/api/v1/auth/refresh').send({ refreshToken: b.refreshToken }).expect(200);
    });

    it('rejects alg:none, wrong-secret and malformed JWT payloads', async () => {
      const user = await registerAndActivate(ctx, '200017');
      const algNone = sign({ sub: user.userId, role: Role.ADMIN }, '', { algorithm: 'none' });
      const wrongSecret = sign({ sub: user.userId, role: Role.ADMIN }, 'attacker-secret');
      const missingSub = sign({ role: Role.ADMIN }, process.env.JWT_ACCESS_SECRET!);

      for (const token of [algNone, wrongSecret, missingSub]) {
        const res = await http()
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${token}`)
          .expect(401);
        expect(res.body.error.code).toBe(ErrorCode.UNAUTHORIZED);
      }
    });
  });

  describe('Input validation and request hardening', () => {
    it('rejects weak passwords and bcrypt >72-byte inputs without 500', async () => {
      for (const password of ['short1', 'nodigitshere', 'A1'.repeat(40)]) {
        const res = await http()
          .post('/api/v1/auth/register')
          .send(registerBody('200018', { password }))
          .expect(400);
        expect(res.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
      }

      const longPassword = 'A1'.repeat(45); // 90 bytes
      const login = await http()
        .post('/api/v1/auth/login')
        .send({ phone: registerBody('200018').phone, password: longPassword, deviceId: 'd' })
        .expect(401);
      expect(login.body.error.code).toBe(ErrorCode.INVALID_CREDENTIALS);

      const hasher = new BcryptPasswordHasher();
      await expect(hasher.compare(longPassword, '$2b$10$ebL3udrDWOpC65Y/9N8.3.C05MGgDldRMSGP3Xjj8XHLEArLivUz6'))
        .resolves.toBe(false);
    });

    it('rejects ADMIN registration, unknown fields and malformed phones', async () => {
      const admin = await http()
        .post('/api/v1/auth/register')
        .send(registerBody('200019', { role: Role.ADMIN }))
        .expect(400);
      expect(admin.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);

      const extra = await http()
        .post('/api/v1/auth/register')
        .send(registerBody('200020', { isAdmin: true }))
        .expect(400);
      expect(extra.body.error.details.fields.isAdmin).toBeDefined();

      const phone = await http()
        .post('/api/v1/auth/register')
        .send(registerBody('200021', { phone: 'not-a-phone' }))
        .expect(400);
      expect(phone.body.error.details.fields.phone).toBeDefined();
    });

    it('enforces the 100kb body limit with a contract error instead of 500', async () => {
      const res = await http()
        .post('/api/v1/auth/login')
        .send({ phone: '+963933100001', password: 'StrongPass1', deviceId: 'x'.repeat(110_000) })
        .expect(400);
      expect(res.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
    });

    it('sets security headers and no-store on responses', async () => {
      const health = await http().get('/api/v1/health').expect(200);
      expect(health.headers['x-content-type-options']).toBe('nosniff');
      expect(health.headers['x-frame-options']).toBe('DENY');
      expect(health.headers['referrer-policy']).toBe('no-referrer');
      expect(health.headers['cache-control']).toBe('no-store');

      const user = await registerAndActivate(ctx, '200022');
      const me = await http()
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${user.accessToken}`)
        .expect(200);
      expect(me.headers['cache-control']).toBe('no-store');
    });

    it('does not reflect arbitrary CORS origins', async () => {
      const evil = await http()
        .get('/api/v1/health')
        .set('Origin', 'https://evil.example')
        .expect(200);
      expect(evil.headers['access-control-allow-origin']).not.toBe('https://evil.example');

      const allowed = await http()
        .get('/api/v1/health')
        .set('Origin', 'http://localhost:3000')
        .expect(200);
      expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    });
  });

  describe('Rate limiting', () => {
    it('blocks login brute force with 429 and Retry-After, ignoring X-Forwarded-For spoofing', async () => {
      const phone = '+963933099999';
      for (let i = 0; i < 20; i++) {
        await http()
          .post('/api/v1/auth/login')
          .set('X-Forwarded-For', `203.0.113.${i}`)
          .send({ phone, password: 'WrongPass1', deviceId: 'device-1' })
          .expect(401);
      }

      const blocked = await http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '203.0.113.99')
        .send({ phone, password: 'WrongPass1', deviceId: 'device-1' })
        .expect(429);
      expect(blocked.body.error.code).toBe(ErrorCode.RATE_LIMITED);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    });

    it('isolates rate-limit buckets per phone number', async () => {
      const a = await registerAndActivate(ctx, '200023');
      const attackerPhone = '+963933088888';
      for (let i = 0; i < 20; i++) {
        await http()
          .post('/api/v1/auth/login')
          .send({ phone: attackerPhone, password: 'WrongPass1', deviceId: 'device-1' })
          .expect(401);
      }
      await http()
        .post('/api/v1/auth/login')
        .send({ phone: attackerPhone, password: 'WrongPass1', deviceId: 'device-1' })
        .expect(429);

      await http()
        .post('/api/v1/auth/login')
        .send({ phone: a.body.phone, password: a.body.password, deviceId: a.body.deviceId })
        .expect(200);
    });

    it('blocks OTP verification brute force at the HTTP layer too', async () => {
      const body = registerBody('200024');
      await http().post('/api/v1/auth/register').send(body).expect(201);

      for (let i = 0; i < 15; i++) {
        await http()
          .post('/api/v1/auth/otp/verify')
          .send({ phone: body.phone, code: '000000', purpose: 'REGISTER' })
          .expect(400);
      }
      const blocked = await http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: body.phone, code: '000000', purpose: 'REGISTER' })
        .expect(429);
      expect(blocked.body.error.code).toBe(ErrorCode.RATE_LIMITED);
    });
  });

  describe('Idempotency concurrency', () => {
    it('rejects missing and malformed Idempotency-Key headers', async () => {
      const user = await registerAndActivate(ctx, '200025');
      const header = { Authorization: `Bearer ${user.accessToken}` };

      const missing = await http().post('/api/v1/_audit/money').set(header).send({ amountSyp: 100 }).expect(400);
      expect(missing.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);

      const malformed = await http()
        .post('/api/v1/_audit/money')
        .set({ ...header, 'Idempotency-Key': 'not-uuid' })
        .send({ amountSyp: 100 })
        .expect(400);
      expect(malformed.body.error.details.fields['Idempotency-Key']).toBeDefined();
    });

    it('executes concurrent requests with the same key exactly once and preserves 201', async () => {
      const user = await registerAndActivate(ctx, '200026');
      const key = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      const req = () => http()
        .post('/api/v1/_audit/money')
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Idempotency-Key', key)
        .send({ amountSyp: 5000 });

      const [a, b] = await Promise.all([req(), req()]);
      expect(a.status).toBe(201);
      expect(b.status).toBe(201);
      expect(a.body).toEqual(b.body);
      expect(ctx.audit.calls).toBe(1);
      expect(ctx.db.idempotencyRecords).toHaveLength(1);

      // Sequential replay after completion also returns the cached 201 response.
      const replay = await req().expect(201);
      expect(replay.body).toEqual(a.body);
      expect(ctx.audit.calls).toBe(1);
    });

    it('releases the reservation on handler error so the client can retry', async () => {
      const user = await registerAndActivate(ctx, '200027');
      const key = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
      const req = () => http()
        .post('/api/v1/_audit/flaky')
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Idempotency-Key', key)
        .send({});

      const failed = await req().expect(500);
      expect(failed.body.error.code).toBe(ErrorCode.INTERNAL_ERROR);

      const recovered = await req().expect(201);
      expect(recovered.body.data).toEqual({ recovered: true });
      expect(ctx.audit.flakyCalls).toBe(2);
    });

    it('scopes idempotency keys per user', async () => {
      const a = await registerAndActivate(ctx, '200028');
      const b = await registerAndActivate(ctx, '200029');
      const key = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

      const send = (token: string) => http()
        .post('/api/v1/_audit/money')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', key)
        .send({ amountSyp: 250 });

      const resA = await send(a.accessToken).expect(201);
      const resB = await send(b.accessToken).expect(201);
      expect(resA.body.data.userId).toBe(a.userId);
      expect(resB.body.data.userId).toBe(b.userId);
      expect(ctx.audit.calls).toBe(2);
      expect(ctx.db.idempotencyRecords).toHaveLength(2);
    });
  });
});

describe('Deployment configuration hardening', () => {
  const base = {
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  };

  it('rejects wildcard CORS and short JWT secrets in staging', () => {
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'staging', CORS_ORIGIN: '*', JWT_ACCESS_SECRET: 'a'.repeat(40) }),
    ).toThrow('CORS_ORIGIN');
    expect(() =>
      validateEnv({
        ...base,
        NODE_ENV: 'staging',
        CORS_ORIGIN: 'https://staging.example.com',
        JWT_ACCESS_SECRET: 'too-short',
      }),
    ).toThrow('JWT_ACCESS_SECRET');
  });

  it('rejects short JWT secrets in production', () => {
    expect(() =>
      validateEnv({
        ...base,
        NODE_ENV: 'production',
        CORS_ORIGIN: 'https://app.example.com',
        OTP_FIXED_CODE: '987654',
        JWT_ACCESS_SECRET: 'too-short',
      }),
    ).toThrow('JWT_ACCESS_SECRET');
  });

  it('does not expose Swagger in production', () => {
    const createDocument = jest.spyOn(SwaggerModule, 'createDocument').mockReturnValue({} as never);
    const setup = jest.spyOn(SwaggerModule, 'setup').mockImplementation(() => undefined);
    const fakeApp = {
      get: () => ({ get: () => 'production' }),
    } as never;

    setupSwagger(fakeApp);
    expect(createDocument).not.toHaveBeenCalled();
    expect(setup).not.toHaveBeenCalled();
    createDocument.mockRestore();
    setup.mockRestore();
  });
});
