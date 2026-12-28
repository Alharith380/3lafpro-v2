import { Role } from '../../../../shared/domain/enums/roles.enum';

export type UserStatusValue = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'CLOSED';
export type KycStatusValue = 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface UserRecord {
  id: string;
  role: Role;
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  alias: string;
  region: string;
  nationalId: string;
  deviceId: string;
  status: UserStatusValue;
  kycStatus: KycStatusValue;
  createdAt: Date;
}

export interface CreateUserInput {
  role: Role;
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  alias: string;
  region: string;
  nationalId: string;
  deviceId: string;
}

export interface UpdateUserProfileInput {
  fullName?: string;
  email?: string;
  region?: string;
}

export abstract class UserRepositoryPort {
  abstract create(input: CreateUserInput): Promise<UserRecord>;
  abstract findById(id: string): Promise<UserRecord | null>;
  abstract findByPhone(phone: string): Promise<UserRecord | null>;
  abstract findByEmail(email: string): Promise<UserRecord | null>;
  abstract findByNationalId(nationalId: string): Promise<UserRecord | null>;
  abstract findByDeviceId(deviceId: string): Promise<UserRecord | null>;
  abstract updateProfile(id: string, input: UpdateUserProfileInput): Promise<UserRecord>;
  abstract updatePasswordHash(id: string, passwordHash: string): Promise<void>;
  abstract markActive(id: string): Promise<UserRecord>;
}
