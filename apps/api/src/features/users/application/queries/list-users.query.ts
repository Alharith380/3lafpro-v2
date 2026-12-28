import { Injectable } from '@nestjs/common';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import {
  AdminUserListQuery,
  AdminUserRepositoryPort,
  AdminUserSortField,
} from '../ports/admin-user.repository';

export interface ListUsersInput {
  role?: AdminUserListQuery['role'];
  status?: AdminUserListQuery['status'];
  q?: string;
  page?: number;
  limit?: number;
  sort?: string;
}

const SORT_FIELDS: readonly AdminUserSortField[] = ['createdAt', 'updatedAt', 'fullName'];

@Injectable()
export class ListUsersQuery {
  constructor(private readonly users: AdminUserRepositoryPort) {}

  async execute(input: ListUsersInput) {
    const page = input.page && input.page >= 1 ? input.page : 1;
    const limit = input.limit && input.limit >= 1 && input.limit <= 100 ? input.limit : 20;
    const { sortField, sortDirection } = this.parseSort(input.sort);

    return this.users.findMany({
      role: input.role,
      status: input.status,
      q: input.q?.trim() || undefined,
      page,
      limit,
      sortField,
      sortDirection,
    });
  }

  /** الصيغة الموحّدة في العقد: `?sort=createdAt:desc`. */
  private parseSort(sort: string | undefined): {
    sortField: AdminUserSortField;
    sortDirection: 'asc' | 'desc';
  } {
    if (!sort) return { sortField: 'createdAt', sortDirection: 'desc' };

    const [field, direction = 'desc'] = sort.split(':');
    if (!SORT_FIELDS.includes(field as AdminUserSortField) || !['asc', 'desc'].includes(direction)) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, 'ترتيب غير صالح', {
        fields: { sort: ['يقبل: createdAt | updatedAt | fullName و asc | desc'] },
      });
    }

    return { sortField: field as AdminUserSortField, sortDirection: direction as 'asc' | 'desc' };
  }
}
