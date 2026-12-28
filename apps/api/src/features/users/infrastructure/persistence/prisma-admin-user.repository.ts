import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma.service';
import {
  AdminUserListQuery,
  AdminUserListResult,
  AdminUserRecord,
  AdminUserRepositoryPort,
} from '../../application/ports/admin-user.repository';
import { UserStatusValue } from '../../domain/value-objects/user-status';

const SELECT = {
  id: true,
  role: true,
  fullName: true,
  phone: true,
  email: true,
  alias: true,
  region: true,
  nationalId: true,
  deviceId: true,
  status: true,
  kycStatus: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class PrismaAdminUserRepository extends AdminUserRepositoryPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findMany(query: AdminUserListQuery): Promise<AdminUserListResult> {
    const where: Prisma.UserWhereInput = {};
    if (query.role) where.role = query.role;
    if (query.status) where.status = query.status;
    if (query.q) {
      where.OR = [
        { fullName: { contains: query.q, mode: 'insensitive' } },
        { email: { contains: query.q, mode: 'insensitive' } },
        { alias: { contains: query.q, mode: 'insensitive' } },
        { phone: { contains: query.q } },
        { nationalId: { contains: query.q } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: SELECT,
        orderBy: [{ [query.sortField]: query.sortDirection }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items: rows as AdminUserRecord[], total, page: query.page, limit: query.limit };
  }

  async findById(id: string): Promise<AdminUserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id }, select: SELECT });
    return (row as AdminUserRecord | null) ?? null;
  }

  async findByAlias(alias: string): Promise<AdminUserRecord | null> {
    const row = await this.prisma.user.findFirst({ where: { alias }, select: SELECT });
    return (row as AdminUserRecord | null) ?? null;
  }

  async updateStatus(id: string, status: UserStatusValue): Promise<AdminUserRecord> {
    const row = await this.prisma.user.update({ where: { id }, data: { status }, select: SELECT });
    return row as AdminUserRecord;
  }
}
