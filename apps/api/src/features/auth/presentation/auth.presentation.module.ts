import { Module } from '@nestjs/common';
import { AuthApplicationModule } from '../application/auth.application.module';
import { AuthInfrastructureModule } from '../infrastructure/auth.infrastructure.module';
import { AuthController } from './http/auth.controller';

@Module({
  imports: [AuthApplicationModule, AuthInfrastructureModule],
  controllers: [AuthController],
})
export class AuthPresentationModule {}
