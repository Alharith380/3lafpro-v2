import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureHttpApp } from '../src/bootstrap/http-setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { ErrorCode } from '../src/shared/domain/errors/error-codes';
import { Role } from '../src/shared/domain/enums/roles.enum';
import { InMemoryPrisma } from './in-memory-prisma';

const registerBody = {
  role: Role.FARMER,
  fullName: 'أحمد العلي',
  phone: '+963933000001',
  email: 'farmer@example.com',
  password: 'StrongPass1',
  region: 'ريف دمشق',
  nationalId: '1234567890',
  deviceId: 'device-1',
};

describe('Sprint 1.3 Auth endpoints', () => {
  let app: INestApplication;
  let db: InMemoryPrisma;

  beforeAll(async () => {
    db = new InMemoryPrisma();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();

    app = moduleRef.createNestApplication();
    configureHttpApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers a user as PENDING_VERIFICATION and sends OTP', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/register').send(registerBody).expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.otpSent).toBe(true);
    expect(res.body.data.user).toMatchObject({
      role: Role.FARMER,
      status: 'PENDING_VERIFICATION',
      kycStatus: 'NOT_SUBMITTED',
      phone: registerBody.phone,
      membership: null,
    });
    expect(res.body.data.user).toHaveProperty('alias');
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
  });

  it('rejects duplicate identity', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/register').send(registerBody).expect(409);
    expect(res.body.error.code).toBe(ErrorCode.DUPLICATE_IDENTITY);
  });

  it('rejects ADMIN registration', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ ...registerBody, phone: '+963933000099', email: 'a@b.com', nationalId: '999', deviceId: 'd99', role: Role.ADMIN })
      .expect(400);
    expect(res.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
  });

  it('enforces OTP resend rate limit', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/send')
      .send({ phone: registerBody.phone, purpose: 'REGISTER' })
      .expect(429);
    expect(res.body.error.code).toBe(ErrorCode.RATE_LIMITED);
    expect(res.body.error.details.resendAfterSeconds).toBeGreaterThan(0);
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('rejects wrong OTP and activates user with 123456', async () => {
    const bad = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({ phone: registerBody.phone, code: '000000', purpose: 'REGISTER' })
      .expect(400);
    expect(bad.body.error.code).toBe(ErrorCode.OTP_INVALID);

    const ok = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({ phone: registerBody.phone, code: '123456', purpose: 'REGISTER' })
      .expect(200);

    expect(ok.body.data.user.status).toBe('ACTIVE');
    expect(ok.body.data.expiresIn).toBe(900);
    expect(typeof ok.body.data.accessToken).toBe('string');
    expect(typeof ok.body.data.refreshToken).toBe('string');
  });

  it('logs in by phone and rejects invalid credentials', async () => {
    const bad = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ phone: registerBody.phone, password: 'WrongPass1', deviceId: 'device-1' })
      .expect(401);
    expect(bad.body.error.code).toBe(ErrorCode.INVALID_CREDENTIALS);

    const ok = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ phone: registerBody.phone, password: registerBody.password, deviceId: 'device-1' })
      .expect(200);
    expect(ok.body.data.user.status).toBe('ACTIVE');
    expect(ok.body.data.accessToken).toBeDefined();
  });

  it('reads and patches /auth/me', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ phone: registerBody.phone, password: registerBody.password, deviceId: 'device-1' })
      .expect(200);
    const token = login.body.data.accessToken;

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(me.body.data.phone).toBe(registerBody.phone);

    const patched = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: 'أحمد الجديد' })
      .expect(200);
    expect(patched.body.data.fullName).toBe('أحمد الجديد');
  });

  it('rotates refreshToken and rejects reuse', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ phone: registerBody.phone, password: registerBody.password, deviceId: 'device-1' })
      .expect(200);
    const oldRefresh = login.body.data.refreshToken;

    const rotated = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh })
      .expect(200);
    expect(rotated.body.data.refreshToken).not.toBe(oldRefresh);
    expect(rotated.body.data.accessToken).toBeDefined();

    const replay = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh })
      .expect(401);
    expect(replay.body.error.code).toBe(ErrorCode.UNAUTHORIZED);
  });

  it('logs out and revokes the refresh token', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ phone: registerBody.phone, password: registerBody.password, deviceId: 'device-1' })
      .expect(200);
    const refresh = login.body.data.refreshToken;

    const out = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`)
      .send({ refreshToken: refresh })
      .expect(200);
    expect(out.body.data).toEqual({ ok: true });

    const after = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refresh })
      .expect(401);
    expect(after.body.error.code).toBe(ErrorCode.UNAUTHORIZED);
  });

  it('resets password via forgot-password OTP and logs in with new password', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ phone: registerBody.phone })
      .expect(200);

    const reset = await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ phone: registerBody.phone, code: '123456', newPassword: 'NewStrongPass1' })
      .expect(200);
    expect(reset.body.data).toEqual({ ok: true });

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ phone: registerBody.phone, password: 'NewStrongPass1', deviceId: 'device-1' })
      .expect(200);
    expect(login.body.data.user.status).toBe('ACTIVE');
  });

  it('changes password and rejects wrong current password', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ phone: registerBody.phone, password: 'NewStrongPass1', deviceId: 'device-1' })
      .expect(200);
    const token = login.body.data.accessToken;

    const bad = await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Wrong', newPassword: 'FinalPass1' })
      .expect(401);
    expect(bad.body.error.code).toBe(ErrorCode.INVALID_CREDENTIALS);

    const ok = await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'NewStrongPass1', newPassword: 'FinalPass1' })
      .expect(200);
    expect(ok.body.data).toEqual({ ok: true });
  });
});
