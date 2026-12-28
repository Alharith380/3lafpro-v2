import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { AppError } from '../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../shared/domain/errors/error-codes';
import { StoragePort } from '../application/storage.port';
import { ObjectContent, PutObjectResult } from '../application/files.types';

const STORAGE_KEY_PATTERN = /^[A-Za-z0-9_-]+$/;

/**
 * تخزين محلي على القرص مع روابط موقّعة HMAC وقصيرة العمر.
 * في الإنتاج يُستبدل بمزوّد سحابي (S3/R2) خلف المنفذ نفسه — العقد لا يتغيّر.
 */
@Injectable()
export class LocalStorageAdapter implements StoragePort {
  private readonly rootDir: string;
  private readonly baseUrl: string;
  private readonly secret: string;

  constructor() {
    this.rootDir = resolve(process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads'));
    const port = process.env.PORT ?? '3000';
    this.baseUrl = (process.env.PUBLIC_BASE_URL ?? `http://localhost:${port}`).replace(/\/$/, '');
    this.secret = process.env.FILE_SIGNING_SECRET ?? 'dev-file-signing-secret';
  }

  async createUploadUrl(storageKey: string, _mimeType: string, expiresAt: Date): Promise<string> {
    this.assertStorageKey(storageKey);
    const exp = expiresAt.getTime();
    const sig = this.sign('upload', storageKey, exp);
    return `${this.baseUrl}/api/v1/files/local-upload/${storageKey}?exp=${exp}&sig=${sig}`;
  }

  async createDownloadUrl(storageKey: string, mimeType: string, expiresAt: Date): Promise<string> {
    this.assertStorageKey(storageKey);
    const exp = expiresAt.getTime();
    const sig = this.sign('download', storageKey, exp, mimeType);
    const query = `mime=${encodeURIComponent(mimeType)}&exp=${exp}&sig=${sig}`;
    return `${this.baseUrl}/api/v1/files/content/${storageKey}?${query}`;
  }

  async fileExists(storageKey: string): Promise<boolean> {
    return existsSync(this.pathOf(storageKey));
  }

  async deleteFile(storageKey: string): Promise<void> {
    await rm(this.pathOf(storageKey), { force: true });
  }

  async putObject(storageKey: string, source: NodeJS.ReadableStream, maxBytes: number): Promise<PutObjectResult> {
    const target = this.pathOf(storageKey);
    mkdirSync(dirname(target), { recursive: true });

    let sizeBytes = 0;
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        sizeBytes += chunk.length;
        if (sizeBytes > maxBytes) {
          callback(new AppError(ErrorCode.FILE_TOO_LARGE, undefined, { maxSizeBytes: maxBytes }));
          return;
        }
        callback(null, chunk);
      },
    });

    try {
      await pipeline(source, limiter, createWriteStream(target));
    } catch (error) {
      await rm(target, { force: true });
      throw error;
    }

    return { sizeBytes };
  }

  async getObject(storageKey: string): Promise<ObjectContent | null> {
    const target = this.pathOf(storageKey);
    if (!existsSync(target)) return null;
    const { size } = statSync(target);
    return { stream: createReadStream(target), sizeBytes: size };
  }

  verifySignedUrl(
    kind: 'upload' | 'download',
    storageKey: string,
    expiresAtMs: number,
    signature: string,
    mimeType?: string,
  ): boolean {
    if (!STORAGE_KEY_PATTERN.test(storageKey)) return false;
    if (!Number.isFinite(expiresAtMs) || expiresAtMs < Date.now()) return false;
    if (!/^[0-9a-f]{64}$/i.test(signature)) return false;

    const expected = this.sign(kind, storageKey, expiresAtMs, mimeType);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature.toLowerCase(), 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private sign(kind: 'upload' | 'download', storageKey: string, exp: number, mimeType?: string): string {
    const payload = `${kind}|${storageKey}|${mimeType ?? ''}|${exp}`;
    return createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  private assertStorageKey(storageKey: string): void {
    if (!STORAGE_KEY_PATTERN.test(storageKey)) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, 'مفتاح تخزين غير صالح');
    }
  }

  private pathOf(storageKey: string): string {
    this.assertStorageKey(storageKey);
    const target = resolve(join(this.rootDir, storageKey));
    if (!target.startsWith(this.rootDir)) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, 'مفتاح تخزين غير صالح');
    }
    return target;
  }
}
