import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { UserStatusValue } from '../../application/ports/user.repository.port';

export function assertCanLogin(status: UserStatusValue): void {
  if (status === 'SUSPENDED' || status === 'BANNED') {
    throw new AppError(ErrorCode.ACCOUNT_SUSPENDED);
  }
  if (status !== 'ACTIVE') {
    throw new AppError(ErrorCode.ACCOUNT_NOT_ACTIVE, undefined, { status });
  }
}

export function assertNotBlocked(status: UserStatusValue): void {
  if (status === 'SUSPENDED' || status === 'BANNED') {
    throw new AppError(ErrorCode.ACCOUNT_SUSPENDED);
  }
}
