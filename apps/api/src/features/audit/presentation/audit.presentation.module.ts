import { Module } from '@nestjs/common';
import { AuditApplicationModule } from '../application/audit.application.module';
import { AuditInterceptor } from './interceptors/audit.interceptor';

@Module({
  imports: [AuditApplicationModule],
  providers: [AuditInterceptor],
  exports: [AuditInterceptor, AuditApplicationModule],
})
export class AuditPresentationModule {}
