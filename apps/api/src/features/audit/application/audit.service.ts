import { Injectable } from '@nestjs/common';
import { AuditEntry, AuditEntryInput } from '../domain/entities/audit-entry';
import { AuditRepositoryPort } from './ports/audit.repository';

/**
 * الواجهة المتفق عليها مع B1 في القسم 6 من ENDPOINTS.md:
 * `audit.log(actor, action, entity)` — تُستدعى من الوحدات الأخرى أو عبر
 * مُرقّم `@Audit` التلقائي على كل مسار موسوم 🔐 في العقد.
 */
@Injectable()
export class AuditService {
  constructor(private readonly repository: AuditRepositoryPort) {}

  async log(entry: AuditEntryInput): Promise<AuditEntry> {
    return this.repository.create(entry);
  }
}
