import { UserRecord } from '../../application/ports/user.repository.port';

export interface UserView {
  id: string;
  role: string;
  fullName: string;
  phone: string;
  email: string;
  alias: string;
  region: string;
  status: string;
  kycStatus: string;
  membership: null;
  createdAt: string;
}

export function toUserView(user: UserRecord): UserView {
  return {
    id: user.id,
    role: user.role,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    alias: user.alias,
    region: user.region,
    status: user.status,
    kycStatus: user.kycStatus,
    membership: null, // B2 owns memberships; populated in Sprint 2.
    createdAt: (user.createdAt instanceof Date ? user.createdAt : new Date(user.createdAt)).toISOString(),
  };
}
