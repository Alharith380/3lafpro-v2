export type FilePurpose = "KYC" | "LISTING" | "RECEIPT" | "DISPUTE";

export type FileStatus = "PENDING_UPLOAD" | "UPLOADED" | "EXPIRED";

export interface FileEntity {
  id: string;
  userId: string;
  purpose: FilePurpose;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  status: FileStatus;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
