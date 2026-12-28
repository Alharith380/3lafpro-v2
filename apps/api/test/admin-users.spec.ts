import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureHttpApp } from '../src/bootstrap/http-setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { ErrorCode } from '../src/shared/domain/errors/error-codes';
import { Role } from '../src/shared/domain/enums/roles.enum';
import { AccessTokenService } from '../src/shared/infrastructure/security/access-token.service';
import { InMemoryPrisma } from './in-memory-prisma';

jest.setTimeout(30000);

let sequence = 0;

function seedUser(db: InMemoryPrisma, overrides: Record<string, unknown> = {}) {
  sequence += 1;
  const user = {
    id: `u_admin_${sequence}`,
    role: Role.FARMER,
    fullName: `مستخدم ${sequence}`,
    phone: `+9639666${String(sequence).padStart(4, '0')}`,
    email: `admin-case${sequence}@example.test`,
    passwordHash: 'not-exposed',
    alias: `فلاح #30${String(sequence).padStart(2, '0')}`,
    region: 'ريف دمشق',
    nationalId: `AID${sequence}000`,
    deviceId: `admin-device-${sequence}`,
    status: 'ACTIVE',
    kycStatus: 'NOT_SUBMITTED',
    createdAt: new Date(Date.UTC(2026, 11, 1 + sequence)),
    updatedAt: new Date(Date.UTC(2026, 11, 1 + sequence)),
    ...overrides,
  };
  db.users.push(user);
  return user;
}

describe('Sprint 1.4 Admin users endpoints', () => {
  let app: INestApplication;
  let db: InMemoryPrisma;
  let adminId: string;
  let adminToken: string;
  let farmerToken: string;

  const http = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    db = new InMemoryPrisma();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();

    app = moduleRef.createNestApplication();
    configureHttpApp(app);
    await app.init();

    const tokens = app.get(AccessTokenService);
    const admin = seedUser(db, { role: Role.ADMIN, alias: 'إدارة #1000' });
    const farmer = seedUser(db, { role: Role.FARMER });
    seedUser(db, { role: Role.TRADER, status: 'SUSPENDED', alias: 'تاجر #7777' });
    seedUser(db, { role: Role.MILL });
    seedUser(db, { role: Role.MILK_TRADER, status: 'BANNED' });
    seedUser(db, { role: Role.INVESTOR, region: 'حمص' });

    adminId = admin.id;
    adminToken = tokens.sign({ id: admin.id, role: Role.ADMIN });
    farmerToken = tokens.sign({ id: farmer.id, role: Role.FARMER });
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires authentication', async () => {
    await http().get('/api/v1/admin/users').expect(401);
  });

  it('forbids non-admin access', async () => {
    const res = await http().get('/api/v1/admin/users').set(auth(farmerToken)).expect(403);
    expect(res.body.error.code).toBe(ErrorCode.FORBIDDEN);

    await http().get('/api/v1/admin/users/u_admin_1').set(auth(farmerToken)).expect(403);
    await http()
      .patch('/api/v1/admin/users/u_admin_1/status')
      .set(auth(farmerToken))
      .send({ status: 'BANNED', reason: 'تجريب' })
      .expect(403);
  });

  it('lists full identities with pagination meta and no secrets', async () => {
    const res = await http().get('/api/v1/admin/users').set(auth(adminToken)).expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(6);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 6, totalPages: 1 });
    expect(res.body.data[0]).toHaveProperty('nationalId');
    expect(res.body.data[0]).toHaveProperty('phone');
    expect(res.body.data[0]).not.toHaveProperty('passwordHash');
  });

  it('filters by role and status', async () => {
    const farmers = await http()
      .get('/api/v1/admin/users?role=FARMER')
      .set(auth(adminToken))
      .expect(200);
    expect(farmers.body.meta.total).toBe(1);
    expect(farmers.body.data.every((u: { role: string }) => u.role === 'FARMER')).toBe(true);

    const banned = await http()
      .get('/api/v1/admin/users?status=BANNED')
      .set(auth(adminToken))
      .expect(200);
    expect(banned.body.meta.total).toBe(1);
    expect(banned.body.data[0].status).toBe('BANNED');
  });

  it('searches identities by alias fragment', async () => {
    const res = await http().get('/api/v1/admin/users?q=7777').set(auth(adminToken)).expect(200);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data[0].alias).toBe('تاجر #7777');
  });

  it('paginates and sorts', async () => {
    const res = await http()
      .get('/api/v1/admin/users?page=2&limit=3&sort=createdAt:asc')
      .set(auth(adminToken))
      .expect(200);

    expect(res.body.meta).toEqual({ page: 2, limit: 3, total: 6, totalPages: 2 });
    expect(res.body.data).toHaveLength(3);
    // asc: الترتيب من الأقدم — المستخدم رقم 4 بعد ثلاثة
    expect(res.body.data[0].id).toBe('u_admin_4');
  });

  it('rejects unknown query parameters and an invalid sort', async () => {
    const unknown = await http()
      .get('/api/v1/admin/users?bogus=1')
      .set(auth(adminToken))
      .expect(400);
    expect(unknown.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);

    const sort = await http()
      .get('/api/v1/admin/users?sort=foo:bar')
      .set(auth(adminToken))
      .expect(400);
    expect(sort.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
  });

  it('returns the 360 profile and always audits the identity disclosure', async () => {
    const target = db.users.find((u) => u.id === 'u_admin_3')!;
    const before = db.auditLogs.length;

    const res = await http()
      .get(`/api/v1/admin/users/${target.id}`)
      .set(auth(adminToken))
      .expect(200);

    expect(res.body.data).toMatchObject({
      id: target.id,
      fullName: target.fullName,
      phone: target.phone,
      email: target.email,
      nationalId: target.nationalId,
      deviceId: target.deviceId,
      status: target.status,
      membership: null,
      credit: { usedSyp: 0 },
      penalties: [],
      orders: [],
    });

    expect(db.auditLogs).toHaveLength(before + 1);
    const entry = db.auditLogs[db.auditLogs.length - 1];
    expect(entry).toMatchObject({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'USER_VIEW',
      entityType: 'USER',
      entityId: target.id,
      from: null,
      to: null,
    });
    expect(entry.createdAt).toBeInstanceOf(Date);
  });

  it('returns NOT_FOUND for unknown users without writing an audit entry', async () => {
    const before = db.auditLogs.length;
    const res = await http()
      .get('/api/v1/admin/users/u_missing')
      .set(auth(adminToken))
      .expect(404);
    expect(res.body.error.code).toBe(ErrorCode.NOT_FOUND);
    expect(db.auditLogs).toHaveLength(before);
  });

  it('changes a status and audits before/after with the reason', async () => {
    const before = db.auditLogs.length;

    const res = await http()
      .patch('/api/v1/admin/users/u_admin_4/status')
      .set(auth(adminToken))
      .send({ status: 'SUSPENDED', reason: 'مخالفة شروط الاستخدام' })
      .expect(200);

    expect(res.body.data.status).toBe('SUSPENDED');
    expect(db.users.find((u) => u.id === 'u_admin_4')!.status).toBe('SUSPENDED');

    expect(db.auditLogs).toHaveLength(before + 1);
    const entry = db.auditLogs[db.auditLogs.length - 1];
    expect(entry).toMatchObject({
      actorId: adminId,
      action: 'USER_STATUS_CHANGED',
      entityType: 'USER',
      entityId: 'u_admin_4',
      from: 'ACTIVE',
      to: 'SUSPENDED',
    });
    expect(entry.metadata).toEqual({ reason: 'مخالفة شروط الاستخدام' });
  });

  it('validates the status value and the reason', async () => {
    const badStatus = await http()
      .patch('/api/v1/admin/users/u_admin_5/status')
      .set(auth(adminToken))
      .send({ status: 'NOPE', reason: 'سبب' })
      .expect(400);
    expect(badStatus.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);

    const missingReason = await http()
      .patch('/api/v1/admin/users/u_admin_5/status')
      .set(auth(adminToken))
      .send({ status: 'ACTIVE' })
      .expect(400);
    expect(missingReason.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(missingReason.body.error.details.fields.reason).toBeDefined();
  });

  it('returns NOT_FOUND when patching an unknown user', async () => {
    const res = await http()
      .patch('/api/v1/admin/users/u_missing/status')
      .set(auth(adminToken))
      .send({ status: 'BANNED', reason: 'غير موجود' })
      .expect(404);
    expect(res.body.error.code).toBe(ErrorCode.NOT_FOUND);
  });
});
