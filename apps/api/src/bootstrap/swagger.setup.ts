import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { API_PREFIX } from './constants';

export function setupSwagger(app: INestApplication): void {
  if (app.get(ConfigService).get<string>('NODE_ENV') === 'production') return;

  const config = new DocumentBuilder()
    .setTitle('3LAF PRO API')
    .setDescription('Contract: docs/contracts/ENDPOINTS.md')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(`${API_PREFIX}/docs`, app, document);
}
