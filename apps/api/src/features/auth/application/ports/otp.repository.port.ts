export type OtpPurposeValue = 'REGISTER' | 'RESET';

export interface OtpRecord {
  id: string;
  userId: string | null;
  phone: string;
  purpose: OtpPurposeValue;
  codeHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  attempts: number;
  createdAt: Date;
}

export abstract class OtpRepositoryPort {
  abstract create(record: { userId?: string | null; phone: string; purpose: OtpPurposeValue; codeHash: string; expiresAt: Date }): Promise<OtpRecord>;
  abstract findLatest(phone: string, purpose: OtpPurposeValue): Promise<OtpRecord | null>;
  abstract findLatestActive(phone: string, purpose: OtpPurposeValue): Promise<OtpRecord | null>;
  abstract consume(id: string): Promise<boolean>;
  abstract incrementAttempts(id: string): Promise<void>;
}
