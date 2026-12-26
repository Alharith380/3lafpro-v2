import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { UserRecord, UserRepositoryPort } from '../ports/user.repository.port';

@Injectable()
export class GetMeQuery {
  constructor(private readonly users: UserRepositoryPort) {}

  async execute(userId: string): Promise<UserRecord> {
    const user = await this.users.findById(userId);
    if (!user) throw new AppError(ErrorCode.UNAUTHORIZED);
    return user;
  }
}
