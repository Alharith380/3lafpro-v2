import { Module } from '@nestjs/common';
import { AdminUserRepositoryPort } from '../application/ports/admin-user.repository';
import { PrismaAdminUserRepository } from './persistence/prisma-admin-user.repository';

@Module({
  providers: [{ provide: AdminUserRepositoryPort, useClass: PrismaAdminUserRepository }],
  exports: [AdminUserRepositoryPort],
})
export class UsersInfrastructureModule {}
