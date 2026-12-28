import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { UpdateUserProfileInput, UserRecord, UserRepositoryPort } from '../ports/user.repository.port';

@Injectable()
export class UpdateMeCommand {
  constructor(private readonly users: UserRepositoryPort) {}

  async execute(userId: string, input: UpdateUserProfileInput): Promise<UserRecord> {
    const existing = await this.users.findById(userId);
    if (!existing) throw new AppError(ErrorCode.UNAUTHORIZED);
    if (input.email) {
      input.email = input.email.toLowerCase();
      if (input.email !== existing.email) {
        const taken = await this.users.findByEmail(input.email);
        if (taken) throw new AppError(ErrorCode.DUPLICATE_IDENTITY);
      }
    }
    return this.users.updateProfile(userId, input);
  }
}
