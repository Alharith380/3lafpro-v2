import { Controller, INestApplication, Post, Body } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureHttpApp } from '../src/bootstrap/http-setup';
import { setupSwagger } from '../src/bootstrap/swagger.setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { ErrorCode } from '../src/shared/domain/errors/error-codes';
import { Public } from '../src/shared/presentation/decorators/public.decorator';

class ProbeDto {
  @IsString()
  name!: string;
}

@Controller('probe')
class ProbeController {
  @Public()
  @Post()
  probe(@Body() _body: ProbeDto): void {
    return;
  }
}

describe('GET /api/v1/health and shared HTTP setup', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    configureHttpApp(app);
    setupSwagger(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns the contract success envelope for /api/v1/health', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(typeof res.body.data.version).toBe('string');
    expect(res.body.data.version.length).toBeGreaterThan(0);
    expect(new Date(res.body.data.time).toISOString()).toBe(res.body.data.time);
    expect(res.body).not.toHaveProperty('meta');
  });

  it('returns the contract error envelope for an unknown route', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/does-not-exist').expect(404);

    expect(res.body).toEqual({
      success: false,
      error: {
        code: ErrorCode.NOT_FOUND,
        message: 'العنصر المطلوب غير موجود',
      },
    });
  });

  it('returns VALIDATION_ERROR with details.fields for invalid input', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/probe').send({}).expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(res.body.error.message).toBe('بيانات ناقصة أو غير صالحة');
    expect(res.body.error.details.fields).toHaveProperty('name');
  });

  it('exposes the Swagger document at /api/v1/docs-json', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/docs-json').expect(200);

    expect(res.body.info.title).toBe('3LAF PRO API');
    expect(res.body.paths).toHaveProperty('/api/v1/health');
  });
});
