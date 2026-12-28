import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { AdminUserRepositoryPort } from '../ports/admin-user.repository';

/** ملف 360 للمستخدم للإدارة — يُكمل ما يملكه B1 ويُضاف ما يأتي لاحقاً من وحدات B2. */
@Injectable()
export class GetUserQuery {
  constructor(private readonly users: AdminUserRepositoryPort) {}

  async execute(userId: string) {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return user;
  }
}
