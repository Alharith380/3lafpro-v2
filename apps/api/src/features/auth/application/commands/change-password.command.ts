import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { PasswordHasherPort } from '../ports/password-hasher.port';
import { RefreshTokenRepositoryPort } from '../ports/refresh-token.repository.port';
import { UserRepositoryPort } from '../ports/user.repository.port';

export interface ChangePasswordInput {
  userId: string;
  currentPassword: string;
  newPassword: string;
}

@Injectable()
export class ChangePasswordCommand {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly refreshTokens: RefreshTokenRepositoryPort,
    private readonly hasher: PasswordHasherPort,
  ) {}

  async execute(input: ChangePasswordInput): Promise<void> {
    const user = await this.users.findById(input.userId);
    if (!user) throw new AppError(ErrorCode.UNAUTHORIZED);

    const ok = await this.hasher.compare(input.currentPassword, user.passwordHash);
    if (!ok) throw new AppError(ErrorCode.INVALID_CREDENTIALS);

    await this.users.updatePasswordHash(user.id, await this.hasher.hash(input.newPassword));
    await this.refreshTokens.revokeAllByUserId(user.id);
  }
}
