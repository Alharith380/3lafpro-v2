import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { assertCanLogin } from '../../domain/policies/auth.policy';
import { AuthTokensService, IssuedTokens } from '../auth-tokens.service';
import { RefreshTokenRepositoryPort } from '../ports/refresh-token.repository.port';
import { UserRepositoryPort } from '../ports/user.repository.port';

@Injectable()
export class RefreshTokenCommand {
  constructor(
    private readonly refreshTokens: RefreshTokenRepositoryPort,
    private readonly users: UserRepositoryPort,
    private readonly tokens: AuthTokensService,
  ) {}

  async execute(refreshToken: string): Promise<IssuedTokens> {
    const hash = this.tokens.hash(refreshToken);
    const record = await this.refreshTokens.findByHash(hash);
    if (!record) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    if (record.revokedAt || record.expiresAt.getTime() < Date.now()) {
      // Reuse detected: revoke the whole family.
      await this.refreshTokens.revokeFamily(record.familyId);
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    const user = await this.users.findById(record.userId);
    if (!user) {
      await this.refreshTokens.revokeFamily(record.familyId);
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }
    assertCanLogin(user.status);

    // Atomic rotation: only the request that flips revokedAt from null may issue a replacement.
    if (!(await this.refreshTokens.revokeById(record.id))) {
      await this.refreshTokens.revokeFamily(record.familyId);
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }
    return this.tokens.issue(user.id, user.role, record.familyId);
  }
}
