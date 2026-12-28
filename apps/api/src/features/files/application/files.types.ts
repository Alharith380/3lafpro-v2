import { Readable } from 'node:stream';
import { FilePurpose } from '../domain/file.entity';

export interface CreateUploadUrlInput {
  userId: string;
  purpose: FilePurpose;
  mimeType: string;
  sizeBytes: number;
}

export interface UploadUrlResult {
  fileId: string;
  uploadUrl: string;
  expiresAt: Date;
}

export interface ConfirmUploadInput {
  fileId: string;
  userId: string;
  role: string;
}

export interface ReadFileInput {
  fileId: string;
  userId: string;
  role: string;
}

export interface FileRef {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

export interface PutObjectResult {
  sizeBytes: number;
}

export interface ObjectContent {
  stream: Readable;
  sizeBytes: number;
}
