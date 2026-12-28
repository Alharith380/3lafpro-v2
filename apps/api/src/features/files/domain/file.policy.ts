// قواعد قبول الملف: الحد الأقصى والنوع المسموح (تُسلَّم مع التوقيع في ENDPOINTS.md).
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 ميجابايت

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type FileRejection = 'FILE_TOO_LARGE' | 'UNSUPPORTED_FILE';

export type FileAcceptance = { ok: true } | { ok: false; reason: FileRejection };

export function evaluateFile(mimeType: string, sizeBytes: number): FileAcceptance {
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return { ok: false, reason: 'UNSUPPORTED_FILE' };
  }
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_FILE_SIZE_BYTES) {
    return { ok: false, reason: 'FILE_TOO_LARGE' };
  }
  return { ok: true };
}
