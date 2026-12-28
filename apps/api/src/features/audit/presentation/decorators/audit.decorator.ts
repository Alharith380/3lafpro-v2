import { applyDecorators, SetMetadata, UseInterceptors } from '@nestjs/common';
import { AuditInterceptor } from '../interceptors/audit.interceptor';

export const AUDIT_KEY = 'audit';

export interface AuditMetadata {
  /** الاسم المتفق عليه في العقد (مثال: USER_VIEW، USER_STATUS_CHANGED). */
  action: string;
  entityType: string;
  /** اسم معامل المسار الذي يحمل معرّف الكيان (افتراضي: id). */
  entityIdParam?: string;
}

/**
 * يُسجّل العملية تلقائياً في سجل العمليات (من، ماذا، متى) بعد نجاحها،
 * ويُسجَّل الكشف عن الهوية دائماً كما ينصّ العقد على المسارات الموسومة 🔐.
 */
export function Audit(meta: AuditMetadata) {
  return applyDecorators(SetMetadata(AUDIT_KEY, meta), UseInterceptors(AuditInterceptor));
}
