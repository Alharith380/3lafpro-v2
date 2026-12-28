import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { OtpCodeHasher } from '../../../../shared/infrastructure/security/otp-code.hasher';
import { MAX_OTP_ATTEMPTS } from '../../domain/policies/otp.policy';
import { PasswordHasherPort } from '../ports/password-hasher.port';
import { RefreshTokenRepositoryPort } from '../ports/refresh-token.repository.port';
import { OtpRepositoryPort } from '../ports/otp.repository.port';
import { UserRepositoryPort } from '../ports/user.repository.port';

export interface ResetPasswordInput {
  phone: string;
  code: string;
  newPassword: string;
}

@Injectable()
export class ResetPasswordCommand {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly otps: OtpRepositoryPort,
    private readonly otpHasher: OtpCodeHasher,
    private readonly refreshTokens: RefreshTokenRepositoryPort,
    private readonly hasher: PasswordHasherPort,
  ) {}

  async execute(input: ResetPasswordInput): Promise<void> {
    const otp = await this.otps.findLatestActive(input.phone, 'RESET');
    if (!otp || otp.attempts >= MAX_OTP_ATTEMPTS) {
      if (otp) await this.otps.consume(otp.id);
      throw new AppError(ErrorCode.OTP_INVALID);
    }
    if (otp.expiresAt.getTime() < Date.now()) {
      throw new AppError(ErrorCode.OTP_EXPIRED);
    }

    if (!this.otpHasher.verify(input.code, otp.codeHash)) {
      await this.otps.incrementAttempts(otp.id);
      throw new AppError(ErrorCode.OTP_INVALID);
    }

    const user = otp.userId ? await this.users.findById(otp.userId) : null;
    if (!user || user.phone !== input.phone) {
      throw new AppError(ErrorCode.OTP_INVALID);
    }

    if (!(await this.otps.consume(otp.id))) {
      throw new AppError(ErrorCode.OTP_INVALID);
    }

    await this.users.updatePasswordHash(user.id, await this.hasher.hash(input.newPassword));
    await this.refreshTokens.revokeAllByUserId(user.id);
  }
}
