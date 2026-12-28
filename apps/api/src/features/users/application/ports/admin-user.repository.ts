import { Role } from '../../../../shared/domain/enums/roles.enum';
import { UserStatusValue } from '../../domain/value-objects/user-status';

export interface AdminUserRecord {
  id: string;
  role: Role;
  fullName: string;
  phone: string;
  email: string;
  alias: string;
  region: string;
  nationalId: string;
  deviceId: string;
  status: UserStatusValue;
  kycStatus: string;
  createdAt: Date;
  updatedAt: Date;
}

export type AdminUserSortField = 'createdAt' | 'updatedAt' | 'fullName';

export interface AdminUserListQuery {
  role?: Role;
  status?: UserStatusValue;
  q?: string;
  page: number;
  limit: number;
  sortField: AdminUserSortField;
  sortDirection: 'asc' | 'desc';
}

export interface AdminUserListResult {
  items: AdminUserRecord[];
  total: number;
  page: number;
  limit: number;
}

/**
 * منفذ مستقل لميزة users (إدارة المستخدمين) — لا يستورد مستودعات ميزة auth.
 * جدول User مشترك في قاعدة البيانات، وكل وحدة تعدّل عبر منفذها.
 */
export abstract class AdminUserRepositoryPort {
  abstract findMany(query: AdminUserListQuery): Promise<AdminUserListResult>;
  abstract findById(id: string): Promise<AdminUserRecord | null>;
  abstract findByAlias(alias: string): Promise<AdminUserRecord | null>;
  abstract updateStatus(id: string, status: UserStatusValue): Promise<AdminUserRecord>;
}
