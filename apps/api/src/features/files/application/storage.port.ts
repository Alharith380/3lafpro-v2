import { Readable } from 'node:stream';
import { ObjectContent, PutObjectResult } from './files.types';

/**
 * منفذ التخزين: الرفع مباشر عبر uploadUrl الموقّع، والقراءة برابط موقّع مؤقت.
 * محول سحابي (S3/R2) يحلّ محلّ المحول المحلي في الإنتاج دون تغيير أي شيء آخر.
 */
export interface StoragePort {
  createUploadUrl(storageKey: string, mimeType: string, expiresAt: Date): Promise<string>;

  createDownloadUrl(storageKey: string, mimeType: string, expiresAt: Date): Promise<string>;

  fileExists(storageKey: string): Promise<boolean>;

  deleteFile(storageKey: string): Promise<void>;

  putObject(storageKey: string, source: Readable, maxBytes: number): Promise<PutObjectResult>;

  getObject(storageKey: string): Promise<ObjectContent | null>;

  /** تحقق من توقيع الرابط المحلي (upload|download) وانتهاء صلاحيته. */
  verifySignedUrl(
    kind: 'upload' | 'download',
    storageKey: string,
    expiresAtMs: number,
    signature: string,
    mimeType?: string,
  ): boolean;
}
