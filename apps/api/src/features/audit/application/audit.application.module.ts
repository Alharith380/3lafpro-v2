import { Module } from '@nestjs/common';
import { AuditInfrastructureModule } from '../infrastructure/audit.infrastructure.module';
import { AuditService } from './audit.service';

@Module({
  imports: [AuditInfrastructureModule],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditApplicationModule {}
