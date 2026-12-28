import { Request } from 'express';
import { AuthUser } from '../../../shared/domain/types/auth-user';

/** تفاصيل يضعها الـ handler على الطلب ليقرأها الـ AuditInterceptor بعد نجاح العملية. */
export interface AuditDetails {
  from?: string | null;
  to?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AuditedRequest extends Request {
  user?: AuthUser;
  auditDetails?: AuditDetails;
}

/** يُستدعى من الـ handler قبل الإرجاع لإثراء سجل العملية (مثال: السبب عند تغيير الحالة). */
export function withAuditDetails(req: AuditedRequest, details: AuditDetails): void {
  req.auditDetails = details;
}
