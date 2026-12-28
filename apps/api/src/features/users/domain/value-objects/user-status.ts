export const USER_STATUS_VALUES = [
  'PENDING_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'BANNED',
  'CLOSED',
] as const;

export type UserStatusValue = (typeof USER_STATUS_VALUES)[number];

/** كائن قيم لاستخدامه مع @IsEnum في DTOs (مطابق لـ UserStatus في العقد). */
export const UserStatusEnum = Object.fromEntries(
  USER_STATUS_VALUES.map((value) => [value, value]),
) as Record<UserStatusValue, UserStatusValue>;
