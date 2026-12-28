import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../../domain/errors/app.error';
import { ErrorCode } from '../../domain/errors/error-codes';
import { Role } from '../../domain/enums/roles.enum';
import { AuthUser } from '../../domain/types/auth-user';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;
    if (!user) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }
    if (!required.includes(user.role)) {
      throw new AppError(ErrorCode.FORBIDDEN);
    }
    return true;
  }
}
