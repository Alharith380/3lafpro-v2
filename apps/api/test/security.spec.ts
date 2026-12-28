import { Controller, Get, INestApplication, Post, Body, UseInterceptors } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureHttpApp } from '../src/bootstrap/http-setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { Role } from '../src/shared/domain/enums/roles.enum';
import { ErrorCode } from '../src/shared/domain/errors/error-codes';
import { CurrentUser } from '../src/shared/presentation/decorators/current-user.decorator';
import { Idempotent } from '../src/shared/presentation/decorators/idempotent.decorator';
import { Public } from '../src/shared/presentation/decorators/public.decorator';
import { Roles } from '../src/shared/presentation/decorators/roles.decorator';
import { AuthUser } from '../src/shared/domain/types/auth-user';
import { AccessTokenService } from '../src/shared/infrastructure/security/access-token.service';

@Controller('_test')
class TestController {
  @Public()
  @Get('public')
  publicRoute() {
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  @Roles(Role.ADMIN)
  @Get('admin')
  admin() {
    return { admin: true };
  }

  @Post('money')
  @Idempotent()
  money(@Body() body: { amountSyp: number }) {
    return { received: body.amountSyp };
  }
}

describe('Sprint 1.2 security base', () => {
  let app: INestApplication;
  let tokens: AccessTokenService;
  const store = new Map<string, any>();
  const byId = new Map<string, any>();
  const users = new Map<string, any>();
  let idSeq = 0;

  const prismaMock = {
    user: {
      findUnique: jest.fn(async ({ where }: any) =>
        users.get(where.id) ?? { id: where.id, role: Role.FARMER, status: 'ACTIVE' },
      ),
    },
    idempotencyRecord: {
      findUnique: jest.fn(async ({ where }: any) => {
        const k = JSON.stringify(where.key_userId_method_path);
        return store.get(k) ?? null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const k = JSON.stringify({
          key: data.key,
          userId: data.userId,
          method: data.method,
          path: data.path,
        });
        if (store.has(k)) {
          const err: any = new Error('Unique constraint');
          err.code = 'P2002';
          throw err;
        }
        const record = { id: `idem_${++idSeq}`, ...data };
        store.set(k, record);
        byId.set(record.id, record);
        return record;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const record = byId.get(where.id);
        if (!record) throw new Error('Record not found');
        Object.assign(record, data);
        return { ...record };
      }),
      delete: jest.fn(async ({ where }: any) => {
        const record = byId.get(where.id);
        if (!record) throw new Error('Record not found');
        const k = JSON.stringify({
          key: record.key,
          userId: record.userId,
          method: record.method,
          path: record.path,
        });
        store.delete(k);
        byId.delete(where.id);
        return { ...record };
      }),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestController],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication();
    configureHttpApp(app);
    await app.init();
    tokens = app.get(AccessTokenService);
  });

  beforeEach(() => {
    store.clear();
    byId.clear();
    users.clear();
    idSeq = 0;
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  const tokenFor = (role: Role, id = 'u_1') =>
    tokens.sign({ id, role });

  it('allows public route without token', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/_test/public').expect(200);
    expect(res.body).toEqual({ success: true, data: { ok: true } });
  });

  it('rejects protected route without token', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/_test/me').expect(401);
    expect(res.body.error.code).toBe(ErrorCode.UNAUTHORIZED);
  });

  it('rejects invalid token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/_test/me')
      .set('Authorization', 'Bearer bad-token')
      .expect(401);
    expect(res.body.error.code).toBe(ErrorCode.UNAUTHORIZED);
  });

  it('returns current user for valid token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/_test/me')
      .set('Authorization', `Bearer ${tokenFor(Role.FARMER, 'u_99')}`)
      .expect(200);
    expect(res.body).toEqual({ success: true, data: { id: 'u_99', role: Role.FARMER } });
  });

  it('enforces requireRole against live role from storage', async () => {
    users.set('u_1', { id: 'u_1', role: Role.FARMER, status: 'ACTIVE' });
    users.set('u_admin', { id: 'u_admin', role: Role.ADMIN, status: 'ACTIVE' });

    const forbidden = await request(app.getHttpServer())
      .get('/api/v1/_test/admin')
      .set('Authorization', `Bearer ${tokenFor(Role.FARMER)}`)
      .expect(403);
    expect(forbidden.body.error.code).toBe(ErrorCode.FORBIDDEN);

    // A forged role claim inside the token must not grant admin access.
    const forged = await request(app.getHttpServer())
      .get('/api/v1/_test/admin')
      .set('Authorization', `Bearer ${tokenFor(Role.ADMIN, 'u_1')}`)
      .expect(403);
    expect(forged.body.error.code).toBe(ErrorCode.FORBIDDEN);

    const ok = await request(app.getHttpServer())
      .get('/api/v1/_test/admin')
      .set('Authorization', `Bearer ${tokenFor(Role.ADMIN, 'u_admin')}`)
      .expect(200);
    expect(ok.body.data).toEqual({ admin: true });
  });

  it('requires Idempotency-Key on idempotent POST', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/_test/money')
      .set('Authorization', `Bearer ${tokenFor(Role.FARMER)}`)
      .send({ amountSyp: 1000 })
      .expect(400);
    expect(res.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(res.body.error.details.fields['Idempotency-Key']).toBeDefined();
  });

  it('replays same response for same Idempotency-Key and same body', async () => {
    const key = '11111111-1111-4111-8111-111111111111';
    const first = await request(app.getHttpServer())
      .post('/api/v1/_test/money')
      .set('Authorization', `Bearer ${tokenFor(Role.FARMER)}`)
      .set('Idempotency-Key', key)
      .send({ amountSyp: 1000 })
      .expect(201);
    const second = await request(app.getHttpServer())
      .post('/api/v1/_test/money')
      .set('Authorization', `Bearer ${tokenFor(Role.FARMER)}`)
      .set('Idempotency-Key', key)
      .send({ amountSyp: 1000 })
      .expect(201);

    expect(first.body).toEqual({ success: true, data: { received: 1000 } });
    expect(second.body).toEqual(first.body);
    expect(store.size).toBe(1);
    // Second request attempts atomic reservation and loses the unique race.
    expect(prismaMock.idempotencyRecord.create).toHaveBeenCalledTimes(2);
  });

  it('returns IDEMPOTENCY_CONFLICT for same key with different body', async () => {
    const key = '22222222-2222-4222-8222-222222222222';
    await request(app.getHttpServer())
      .post('/api/v1/_test/money')
      .set('Authorization', `Bearer ${tokenFor(Role.FARMER)}`)
      .set('Idempotency-Key', key)
      .send({ amountSyp: 1000 })
      .expect(201);

    const conflict = await request(app.getHttpServer())
      .post('/api/v1/_test/money')
      .set('Authorization', `Bearer ${tokenFor(Role.FARMER)}`)
      .set('Idempotency-Key', key)
      .send({ amountSyp: 2000 })
      .expect(409);
    expect(conflict.body.error.code).toBe(ErrorCode.IDEMPOTENCY_CONFLICT);
  });
});
