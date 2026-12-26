import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { Role } from '../../../../shared/domain/enums/roles.enum';
import { OtpCodeHasher } from '../../../../shared/infrastructure/security/otp-code.hasher';
import { AliasGeneratorPort } from '../ports/alias-generator.port';
import { OtpRepositoryPort } from '../ports/otp.repository.port';
import { PasswordHasherPort } from '../ports/password-hasher.port';
import { UserRecord, UserRepositoryPort } from '../ports/user.repository.port';

export interface RegisterUserInput {
  role: Role;
  fullName: string;
  phone: string;
  email: string;
  password: string;
  region: string;
  nationalId: string;
  deviceId: string;
}

const ALLOWED_REGISTER_ROLES = new Set<Role>([
  Role.FARMER,
  Role.TRADER,
  Role.MILL,
  Role.MILK_TRADER,
  Role.INVESTOR,
]);

@Injectable()
export class RegisterUserCommand {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly otps: OtpRepositoryPort,
    private readonly hasher: PasswordHasherPort,
    private readonly aliasGenerator: AliasGeneratorPort,
    private readonly otpHasher: OtpCodeHasher,
    private readonly config: ConfigService,
  ) {}

  async execute(input: RegisterUserInput): Promise<{ user: UserRecord; otpSent: true }> {
    if (!ALLOWED_REGISTER_ROLES.has(input.role)) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, 'الدور غير مسموح للتسجيل', {
        fields: { role: ['الدور غير مسموح للتسجيل'] },
      });
    }

    await this.assertNoDuplicate(input);

    const alias = await this.aliasGenerator.generate(input.role);
    const passwordHash = await this.hasher.hash(input.password);
    const user = await this.users.create({
      role: input.role,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email.toLowerCase(),
      passwordHash,
      alias,
      region: input.region,
      nationalId: input.nationalId,
      deviceId: input.deviceId,
    });

    await this.createRegisterOtp(user.id, user.phone);

    return { user, otpSent: true };
  }

  private async assertNoDuplicate(input: RegisterUserInput): Promise<void> {
    const [phone, email, nationalId, deviceId] = await Promise.all([
      this.users.findByPhone(input.phone),
      this.users.findByEmail(input.email.toLowerCase()),
      this.users.findByNationalId(input.nationalId),
      this.users.findByDeviceId(input.deviceId),
    ]);
    if (phone || email || nationalId || deviceId) {
      throw new AppError(ErrorCode.DUPLICATE_IDENTITY);
    }
  }

  private async createRegisterOtp(userId: string, phone: string): Promise<void> {
    const code = this.config.get<string>('OTP_FIXED_CODE') ?? '123456';
    const ttlSeconds = this.config.get<number>('OTP_TTL_SECONDS') ?? 300;
    const codeHash = this.otpHasher.hash(code);
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await this.otps.create({ userId, phone, purpose: 'REGISTER', codeHash, expiresAt });
  }
}
