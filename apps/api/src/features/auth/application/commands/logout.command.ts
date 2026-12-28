import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { AuthTokensService } from '../auth-tokens.service';
import { RefreshTokenRepositoryPort } from '../ports/refresh-token.repository.port';

@Injectable()
export class LogoutCommand {
  constructor(
    private readonly refreshTokens: RefreshTokenRepositoryPort,
    private readonly tokens: AuthTokensService,
  ) {}

  async execute(refreshToken: string, userId: string): Promise<void> {
    const record = await this.refreshTokens.findByHash(this.tokens.hash(refreshToken));
    if (!record) return;
    if (record.userId !== userId) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }
    await this.refreshTokens.revokeById(record.id);
  }
}
