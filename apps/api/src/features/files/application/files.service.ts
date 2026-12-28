import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppError } from '../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../shared/domain/errors/error-codes';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  evaluateFile,
} from '../domain/file.policy';
import { FileEntity } from '../domain/file.entity';
import { FileRepository } from '../domain/file.repository';
import {
  ConfirmUploadInput,
  CreateUploadUrlInput,
  FileRef,
  ReadFileInput,
  UploadUrlResult,
} from './files.types';
import { StoragePort } from './storage.port';

export const FILE_REPOSITORY = 'FILE_REPOSITORY';
export const STORAGE_PORT = 'STORAGE_PORT';

const ADMIN_ROLE = 'ADMIN';

@Injectable()
export class FilesService {
  private readonly uploadExpiryMinutes = 15;
  private readonly downloadExpiryMinutes = 10;

  constructor(
    @Inject(FILE_REPOSITORY)
    private readonly repository: FileRepository,

    @Inject(STORAGE_PORT)
    private readonly storage: StoragePort,
  ) {}

  async createUploadUrl(input: CreateUploadUrlInput): Promise<UploadUrlResult> {
    const acceptance = evaluateFile(input.mimeType, input.sizeBytes);
    if (!acceptance.ok) {
      throw acceptance.reason === 'FILE_TOO_LARGE'
        ? new AppError(ErrorCode.FILE_TOO_LARGE, undefined, { maxSizeBytes: MAX_FILE_SIZE_BYTES })
        : new AppError(ErrorCode.UNSUPPORTED_FILE, undefined, {
            allowedMimeTypes: [...ALLOWED_MIME_TYPES],
          });
    }

    const id = randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.uploadExpiryMinutes * 60 * 1000);
    const storageKey = `${input.userId}_${id}`;

    const file: FileEntity = {
      id,
      userId: input.userId,
      purpose: input.purpose,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      storageKey,
      status: 'PENDING_UPLOAD',
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    await this.repository.create(file);

    const uploadUrl = await this.storage.createUploadUrl(
      storageKey,
      input.mimeType,
      expiresAt,
    );

    return { fileId: id, uploadUrl, expiresAt };
  }

  async confirmUpload(input: ConfirmUploadInput): Promise<FileRef> {
    const file = await this.repository.findById(input.fileId);
    if (!file || !this.canAccess(file, input.userId, input.role)) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }

    if (file.status !== 'PENDING_UPLOAD') {
      throw new AppError(ErrorCode.INVALID_STATE_TRANSITION, 'حالة الملف لا تسمح بتأكيد الرفع');
    }

    if (file.expiresAt <= new Date()) {
      throw new AppError(ErrorCode.CONFLICT, 'انتهت صلاحية رابط الرفع');
    }

    const exists = await this.storage.fileExists(file.storageKey);
    if (!exists) {
      throw new AppError(ErrorCode.INVALID_STATE_TRANSITION, 'لم يتم رفع الملف إلى التخزين بعد');
    }

    const uploaded: FileEntity = { ...file, status: 'UPLOADED', updatedAt: new Date() };
    await this.repository.update(uploaded);

    const url = await this.storage.createDownloadUrl(
      file.storageKey,
      file.mimeType,
      new Date(Date.now() + this.downloadExpiryMinutes * 60 * 1000),
    );

    return { id: file.id, url, mimeType: file.mimeType, sizeBytes: file.sizeBytes };
  }

  async getFile(input: ReadFileInput): Promise<FileRef> {
    const file = await this.repository.findById(input.fileId);
    if (!file || !this.canAccess(file, input.userId, input.role)) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }

    if (file.status !== 'UPLOADED') {
      throw new AppError(ErrorCode.CONFLICT, 'الملف غير متاح');
    }

    const url = await this.storage.createDownloadUrl(
      file.storageKey,
      file.mimeType,
      new Date(Date.now() + this.downloadExpiryMinutes * 60 * 1000),
    );

    return { id: file.id, url, mimeType: file.mimeType, sizeBytes: file.sizeBytes };
  }

  /** مالك الملف أو الإدارة فقط — لا تسريب لملفات الآخرين. */
  private canAccess(file: FileEntity, userId: string, role: string): boolean {
    return file.userId === userId || role === ADMIN_ROLE;
  }
}
