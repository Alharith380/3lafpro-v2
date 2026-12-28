import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import express from 'express';
import { ErrorCode } from '../shared/domain/errors/error-codes';
import { API_PREFIX } from './constants';

export function configureHttpApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();

  const corsOrigin = config.get<string>('CORS_ORIGIN', 'http://localhost:3000');
  const allowAnyOrigin = corsOrigin === '*';
  app.enableCors({
    origin: allowAnyOrigin ? true : corsOrigin.split(',').map((value) => value.trim()),
    // Reflecting any origin with credentials enabled is a CSRF risk.
    credentials: !allowAnyOrigin,
  });

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use((_req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        const fields: Record<string, string[]> = {};
        for (const error of errors) {
          fields[error.property] = Object.values(error.constraints ?? {});
        }
        return new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          details: { fields },
        });
      },
    }),
  );
}
