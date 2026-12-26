import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service';
import { RefreshTokenRecord, RefreshTokenRepositoryPort } from '../../application/ports/refresh-token.repository.port';

@Injectable()
export class PrismaRefreshTokenRepository extends RefreshTokenRepositoryPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(record: { userId: string; tokenHash: string; familyId: string; expiresAt: Date }): Promise<RefreshTokenRecord> {
    return (await this.prisma.refreshToken.create({ data: record })) as unknown as RefreshTokenRecord;
  }

  async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return (await this.prisma.refreshToken.findUnique({ where: { tokenHash } })) as unknown as RefreshTokenRecord | null;
  }

  async revokeById(id: string): Promise<boolean> {
    const result = await this.prisma.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count > 0;
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async revokeAllByUserId(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
