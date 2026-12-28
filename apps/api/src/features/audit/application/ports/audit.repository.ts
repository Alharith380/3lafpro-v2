import { AuditEntry, AuditEntryInput } from '../../domain/entities/audit-entry';

export abstract class AuditRepositoryPort {
  abstract create(entry: AuditEntryInput): Promise<AuditEntry>;
}
