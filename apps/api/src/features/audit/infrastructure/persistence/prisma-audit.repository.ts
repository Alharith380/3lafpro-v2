import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service';
import { AuditEntry, AuditEntryInput } from '../../domain/entities/audit-entry';
import { AuditRepositoryPort } from '../../application/ports/audit.repository';

@Injectable()
export class PrismaAuditRepository extends AuditRepositoryPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(entry: AuditEntryInput): Promise<AuditEntry> {
    const row = await this.prisma.auditLog.create({
      data: {
        actorId: entry.actorId,
        actorRole: (entry.actorRole ?? null) as never,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        from: entry.from ?? null,
        to: entry.to ?? null,
        metadata: (entry.metadata ?? undefined) as never,
      },
    });

    return {
      id: row.id,
      actorId: row.actorId,
      actorRole: row.actorRole,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      from: row.from,
      to: row.to,
      metadata: (row.metadata ?? null) as Record<string, unknown> | null,
      createdAt: row.createdAt,
    };
  }
}
