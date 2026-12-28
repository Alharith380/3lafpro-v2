// صيغة سجل العمليات: من (المنفّذ)، ماذا (الإجراء والكيان)، متى (createdAt).
// القيمتان from/to تسجّلان الحالة قبل/بعد عند تغيير الحالة.
export interface AuditEntryInput {
  actorId: string;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  from?: string | null;
  to?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AuditEntry extends AuditEntryInput {
  id: string;
  createdAt: Date;
}
