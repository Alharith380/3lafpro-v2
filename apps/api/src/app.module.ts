import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AuthPresentationModule } from './features/auth/presentation/auth.presentation.module';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { validateEnv } from './shared/infrastructure/config/env.validation';
import { SecurityModule } from './shared/infrastructure/security/security.module';
import { JwtAuthGuard } from './shared/presentation/guards/jwt-auth.guard';
import { RolesGuard } from './shared/presentation/guards/roles.guard';
import { SharedPresentationModule } from './shared/presentation/shared.presentation.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    InfrastructureModule,
    SecurityModule,
    SharedPresentationModule,
    AuthPresentationModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
