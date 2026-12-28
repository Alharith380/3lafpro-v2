import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { assertCanLogin } from '../../domain/policies/auth.policy';
import { AuthTokensService, IssuedTokens } from '../auth-tokens.service';
import { PasswordHasherPort } from '../ports/password-hasher.port';
import { UserRecord, UserRepositoryPort } from '../ports/user.repository.port';

export interface LoginInput {
  phone: string;
  password: string;
  deviceId: string;
}

// Equalizes bcrypt work when the phone does not exist to prevent timing-based enumeration.
const DUMMY_PASSWORD_HASH = '$2b$10$ebL3udrDWOpC65Y/9N8.3.C05MGgDldRMSGP3Xjj8XHLEArLivUz6';

@Injectable()
export class LoginCommand {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly hasher: PasswordHasherPort,
    private readonly tokens: AuthTokensService,
  ) {}

  async execute(input: LoginInput): Promise<{ user: UserRecord } & IssuedTokens> {
    const user = await this.users.findByPhone(input.phone);
    const ok = await this.hasher.compare(input.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !ok) {
      throw new AppError(ErrorCode.INVALID_CREDENTIALS);
    }

    assertCanLogin(user.status);

    const tokens = await this.tokens.issue(user.id, user.role);
    return { user, ...tokens };
  }
}
