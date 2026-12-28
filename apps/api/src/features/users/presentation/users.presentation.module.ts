import { Module } from '@nestjs/common';
import { AuditPresentationModule } from '../../audit/presentation/audit.presentation.module';
import { UsersApplicationModule } from '../application/users.application.module';
import { AdminUsersController } from './http/admin-users.controller';

@Module({
  imports: [UsersApplicationModule, AuditPresentationModule],
  controllers: [AdminUsersController],
})
export class UsersPresentationModule {}
