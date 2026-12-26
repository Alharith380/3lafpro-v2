import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { OtpCodeHasher } from '../../../../shared/infrastructure/security/otp-code.hasher';
import { OtpPurposeValue, OtpRepositoryPort } from '../ports/otp.repository.port';
import { UserRepositoryPort } from '../ports/user.repository.port';

export interface SendOtpInput {
  phone: string;
  purpose: OtpPurposeValue;
}

@Injectable()
export class SendOtpCommand {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly otps: OtpRepositoryPort,
    private readonly otpHasher: OtpCodeHasher,
    private readonly config: ConfigService,
  ) {}

  async execute(input: SendOtpInput): Promise<{ sent: true; resendAfterSeconds: number }> {
    const resendSeconds = this.config.get<number>('OTP_RESEND_SECONDS') ?? 60;
    const ttlSeconds = this.config.get<number>('OTP_TTL_SECONDS') ?? 300;
    const fixedCode = this.config.get<string>('OTP_FIXED_CODE') ?? '123456';

    const latest = await this.otps.findLatest(input.phone, input.purpose);
    if (latest) {
      const elapsedMs = Date.now() - latest.createdAt.getTime();
      const resendMs = resendSeconds * 1000;
      if (elapsedMs < resendMs) {
        const retryAfter = Math.ceil((resendMs - elapsedMs) / 1000);
        throw new AppError(ErrorCode.RATE_LIMITED, undefined, { resendAfterSeconds: retryAfter });
      }
    }

    const user = await this.users.findByPhone(input.phone);
    // Do not leak user existence; never issue a REGISTER OTP for an already activated account.
    const eligible =
      user !== null &&
      (input.purpose === 'RESET' || user.status === 'PENDING_VERIFICATION');
    if (eligible) {
      const codeHash = this.otpHasher.hash(fixedCode);
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
      await this.otps.create({ userId: user.id, phone: input.phone, purpose: input.purpose, codeHash, expiresAt });
    }

    return { sent: true, resendAfterSeconds: resendSeconds };
  }
}
