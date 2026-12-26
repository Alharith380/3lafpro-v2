import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service';
import { OtpPurposeValue, OtpRecord, OtpRepositoryPort } from '../../application/ports/otp.repository.port';

@Injectable()
export class PrismaOtpRepository extends OtpRepositoryPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(record: { userId?: string | null; phone: string; purpose: OtpPurposeValue; codeHash: string; expiresAt: Date }): Promise<OtpRecord> {
    // Invalidate older unconsumed codes so a new OTP supersedes them completely.
    await this.prisma.otpCode.updateMany({
      where: { phone: record.phone, purpose: record.purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    return (await this.prisma.otpCode.create({ data: { ...record, userId: record.userId ?? null } })) as unknown as OtpRecord;
  }

  async findLatest(phone: string, purpose: OtpPurposeValue): Promise<OtpRecord | null> {
    return (await this.prisma.otpCode.findFirst({
      where: { phone, purpose },
      orderBy: { createdAt: 'desc' },
    })) as unknown as OtpRecord | null;
  }

  async findLatestActive(phone: string, purpose: OtpPurposeValue): Promise<OtpRecord | null> {
    return (await this.prisma.otpCode.findFirst({
      where: { phone, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    })) as unknown as OtpRecord | null;
  }

  async consume(id: string): Promise<boolean> {
    const result = await this.prisma.otpCode.updateMany({
      where: { id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    return result.count > 0;
  }

  async incrementAttempts(id: string): Promise<void> {
    await this.prisma.otpCode.update({ where: { id }, data: { attempts: { increment: 1 } } });
  }
}
