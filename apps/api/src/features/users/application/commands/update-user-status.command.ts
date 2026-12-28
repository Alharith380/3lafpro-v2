import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { UserStatusValue } from '../../domain/value-objects/user-status';
import { AdminUserRepositoryPort } from '../ports/admin-user.repository';

export interface UpdateUserStatusInput {
  userId: string;
  status: UserStatusValue;
  reason: string;
}

@Injectable()
export class UpdateUserStatusCommand {
  constructor(private readonly users: AdminUserRepositoryPort) {}

  async execute(input: UpdateUserStatusInput) {
    const existing = await this.users.findById(input.userId);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }

    // اقرأ الحالة القديمة قبل الكتابة (المنفذ قد يعيد المصفوفة نفسها).
    const from = existing.status;
    const user = await this.users.updateStatus(input.userId, input.status);

    return { user, from, to: user.status };
  }
}
