import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { AppError } from '../../domain/errors/app.error';
import { ErrorCode } from '../../domain/errors/error-codes';
import { AuthUser } from '../../domain/types/auth-user';

@Injectable()
export class TokenSubjectVerifier {
  constructor(private readonly prisma: PrismaService) {}

  async verify(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, status: true },
    });
    if (!user) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }
    if (user.status === 'SUSPENDED' || user.status === 'BANNED') {
      throw new AppError(ErrorCode.ACCOUNT_SUSPENDED);
    }
    if (user.status !== 'ACTIVE') {
      throw new AppError(ErrorCode.ACCOUNT_NOT_ACTIVE, undefined, { status: user.status });
    }
    return { id: user.id, role: user.role as AuthUser['role'] };
  }
}
