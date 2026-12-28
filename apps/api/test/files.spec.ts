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

function seedUser(db: InMemoryPrisma, overrides: Record<string, unknown> = {}) {
  const index = db.users.length + 1;
  const user = {
    id: `u_file_${index}`,
    role: Role.FARMER,
    fullName: 'مستخدم ملفات',
    phone: `+9639555${String(index).padStart(4, '0')}`,
    email: `files${index}@example.test`,
    passwordHash: 'not-exposed',
    alias: `فلاح #20${String(index).padStart(2, '0')}`,
    region: 'ريف دمشق',
    nationalId: `FID${index}000`,
    deviceId: `file-device-${index}`,
    status: 'ACTIVE',
    kycStatus: 'NOT_SUBMITTED',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
  db.users.push(user);
  return user;
}

describe('Sprint 1.2 Files endpoints', () => {
  let app: INestApplication;
  let db: InMemoryPrisma;
  let ownerToken: string;
  let otherToken: string;
  let adminToken: string;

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
    const owner = seedUser(db);
    const other = seedUser(db, { role: Role.TRADER });
    const admin = seedUser(db, { role: Role.ADMIN });
    ownerToken = tokens.sign({ id: owner.id, role: Role.FARMER });
    otherToken = tokens.sign({ id: other.id, role: Role.TRADER });
    adminToken = tokens.sign({ id: admin.id, role: Role.ADMIN });
  });

  afterAll(async () => {
    await app.close();
  });

  async function uploadAndConfirm(token: string, mimeType = 'image/jpeg'): Promise<string> {
    const created = await http()
      .post('/api/v1/files/upload-url')
      .set(auth(token))
      .send({ purpose: 'KYC', mimeType, sizeBytes: 4 })
      .expect(200);

    const { fileId, uploadUrl } = created.body.data;
    const url = new URL(uploadUrl);
    await http()
      .put(url.pathname + url.search)
      .set('Content-Type', mimeType)
      .send(Buffer.from([1, 2, 3, 4]))
      .expect(200);

    const confirmed = await http()
      .post(`/api/v1/files/${fileId}/confirm`)
      .set(auth(token))
      .expect(200);
    expect(confirmed.body.data.id).toBe(fileId);
    return fileId;
  }

  it('requires authentication', async () => {
    await http()
      .post('/api/v1/files/upload-url')
      .send({ purpose: 'KYC', mimeType: 'image/jpeg', sizeBytes: 100 })
      .expect(401);
  });

  it('rejects files above the size limit with FILE_TOO_LARGE', async () => {
    const res = await http()
      .post('/api/v1/files/upload-url')
      .set(auth(ownerToken))
      .send({ purpose: 'KYC', mimeType: 'image/jpeg', sizeBytes: 11 * 1024 * 1024 })
      .expect(400);

    expect(res.body.error.code).toBe(ErrorCode.FILE_TOO_LARGE);
    expect(res.body.error.details.maxSizeBytes).toBe(10 * 1024 * 1024);
  });

  it('rejects unsupported types with UNSUPPORTED_FILE', async () => {
    const res = await http()
      .post('/api/v1/files/upload-url')
      .set(auth(ownerToken))
      .send({ purpose: 'KYC', mimeType: 'application/zip', sizeBytes: 100 })
      .expect(400);

    expect(res.body.error.code).toBe(ErrorCode.UNSUPPORTED_FILE);
    expect(res.body.error.details.allowedMimeTypes).toContain('image/jpeg');
  });

  it('runs the direct-upload flow and serves the signed content link', async () => {
    const created = await http()
      .post('/api/v1/files/upload-url')
      .set(auth(ownerToken))
      .send({ purpose: 'LISTING', mimeType: 'image/png', sizeBytes: 4 })
      .expect(200);

    const { fileId, uploadUrl, expiresAt } = created.body.data;
    expect(fileId).toBeDefined();
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());

    const uploadUrlObject = new URL(uploadUrl);
    await http()
      .put(uploadUrlObject.pathname + uploadUrlObject.search)
      .set('Content-Type', 'image/png')
      .send(Buffer.from([9, 9, 9, 9]))
      .expect(200);

    const confirmed = await http()
      .post(`/api/v1/files/${fileId}/confirm`)
      .set(auth(ownerToken))
      .expect(200);
    expect(confirmed.body.data).toMatchObject({
      id: fileId,
      mimeType: 'image/png',
      sizeBytes: 4,
    });

    const contentUrl = new URL(confirmed.body.data.url);
    const content = await http()
      .get(contentUrl.pathname + contentUrl.search)
      .expect(200);
    expect(content.headers['content-type']).toContain('image/png');
    expect(content.headers['content-length']).toBe('4');

    // توقيع مزوّر يُرفض
    const tampered = contentUrl.pathname + '?mime=image%2Fpng&exp=' +
      contentUrl.searchParams.get('exp') + '&sig=' + 'a'.repeat(64);
    await http().get(tampered).expect(404);
  });

  it('rejects confirming a file that was never uploaded', async () => {
    const created = await http()
      .post('/api/v1/files/upload-url')
      .set(auth(ownerToken))
      .send({ purpose: 'KYC', mimeType: 'image/jpeg', sizeBytes: 10 })
      .expect(200);

    const res = await http()
      .post(`/api/v1/files/${created.body.data.fileId}/confirm`)
      .set(auth(ownerToken))
      .expect(409);
    expect(res.body.error.code).toBe(ErrorCode.INVALID_STATE_TRANSITION);
  });

  it('does not expose another user’s file but allows the owner and admin', async () => {
    const fileId = await uploadAndConfirm(ownerToken);

    const stranger = await http().get(`/api/v1/files/${fileId}`).set(auth(otherToken)).expect(404);
    expect(stranger.body.error.code).toBe(ErrorCode.NOT_FOUND);

    const owner = await http().get(`/api/v1/files/${fileId}`).set(auth(ownerToken)).expect(200);
    expect(owner.body.data.id).toBe(fileId);

    const admin = await http().get(`/api/v1/files/${fileId}`).set(auth(adminToken)).expect(200);
    expect(admin.body.data.id).toBe(fileId);
  });

  it('does not allow confirming someone else’s upload', async () => {
    const created = await http()
      .post('/api/v1/files/upload-url')
      .set(auth(ownerToken))
      .send({ purpose: 'KYC', mimeType: 'image/jpeg', sizeBytes: 10 })
      .expect(200);

    const res = await http()
      .post(`/api/v1/files/${created.body.data.fileId}/confirm`)
      .set(auth(otherToken))
      .expect(404);
    expect(res.body.error.code).toBe(ErrorCode.NOT_FOUND);
  });
});
