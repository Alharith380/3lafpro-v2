import { Module } from '@nestjs/common';
import { AuditRepositoryPort } from '../application/ports/audit.repository';
import { PrismaAuditRepository } from './persistence/prisma-audit.repository';

@Module({
  providers: [{ provide: AuditRepositoryPort, useClass: PrismaAuditRepository }],
  exports: [AuditRepositoryPort],
})
export class AuditInfrastructureModule {}
