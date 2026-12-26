import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { OtpCodeHasher } from '../../../../shared/infrastructure/security/otp-code.hasher';
import { MAX_OTP_ATTEMPTS } from '../../domain/policies/otp.policy';
import { AuthTokensService, IssuedTokens } from '../auth-tokens.service';
import { OtpPurposeValue, OtpRepositoryPort } from '../ports/otp.repository.port';
import { UserRecord, UserRepositoryPort } from '../ports/user.repository.port';

export interface VerifyOtpInput {
  phone: string;
  code: string;
  purpose: OtpPurposeValue;
}

export type VerifyOtpResult =
  | ({ user: UserRecord } & IssuedTokens)
  | { verified: true };

@Injectable()
export class VerifyOtpCommand {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly otps: OtpRepositoryPort,
    private readonly otpHasher: OtpCodeHasher,
    private readonly tokens: AuthTokensService,
  ) {}

  async execute(input: VerifyOtpInput): Promise<VerifyOtpResult> {
    const otp = await this.otps.findLatestActive(input.phone, input.purpose);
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

    // Atomic consume prevents concurrent replay of the same OTP.
    if (!(await this.otps.consume(otp.id))) {
      throw new AppError(ErrorCode.OTP_INVALID);
    }

    if (input.purpose === 'REGISTER') {
      if (!otp.userId) throw new AppError(ErrorCode.OTP_INVALID);
      const user = await this.users.findById(otp.userId);
      if (!user || user.phone !== input.phone || user.status !== 'PENDING_VERIFICATION') {
        throw new AppError(ErrorCode.OTP_INVALID);
      }
      const activated = await this.users.markActive(user.id);
      const tokens = await this.tokens.issue(activated.id, activated.role);
      return { user: activated, ...tokens };
    }

    return { verified: true };
  }
}
