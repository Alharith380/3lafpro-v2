import { AdminUserRecord } from '../../application/ports/admin-user.repository';

export interface AdminUserView {
  id: string;
  role: string;
  fullName: string;
  phone: string;
  email: string;
  alias: string;
  region: string;
  nationalId: string;
  deviceId: string;
  status: string;
  kycStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser360View extends AdminUserView {
  membership: null;
  credit: { usedSyp: number };
  penalties: unknown[];
  orders: unknown[];
}

function iso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

/** الهوية الكاملة — للإدارة فقط عبر /admin/* كما ينصّ العقد. */
export function toAdminUserView(user: AdminUserRecord): AdminUserView {
  return {
    id: user.id,
    role: user.role,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    alias: user.alias,
    region: user.region,
    nationalId: user.nationalId,
    deviceId: user.deviceId,
    status: user.status,
    kycStatus: user.kycStatus,
    createdAt: iso(user.createdAt),
    updatedAt: iso(user.updatedAt),
  };
}

/**
 * ملف 360: الهوية + العضوية + الدين + العقوبات + الطلبات.
 * الأقسام غير الهوية تُملأ عند وصول وحداتها:
 * membership ← Sprint 2 · penalties ← Sprint 6 · orders ← Sprint 4 · credit ← منفذ B1 في Sprint 5.
 */
export function toUser360View(user: AdminUserRecord): AdminUser360View {
  return {
    ...toAdminUserView(user),
    membership: null,
    credit: { usedSyp: 0 },
    penalties: [],
    orders: [],
  };
}
