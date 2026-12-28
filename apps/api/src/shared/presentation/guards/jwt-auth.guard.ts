import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AppError } from '../../domain/errors/app.error';
import { ErrorCode } from '../../domain/errors/error-codes';
import { AuthUser } from '../../domain/types/auth-user';
import { AccessTokenService } from '../../infrastructure/security/access-token.service';
import { TokenSubjectVerifier } from '../../infrastructure/security/token-subject.verifier';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AccessTokenService,
    private readonly subjects: TokenSubjectVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = request.header('authorization') ?? request.header('Authorization');
    if (!header || !header.startsWith('Bearer ')) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    let userId: string;
    try {
      const payload = this.tokens.verify(token);
      userId = payload.sub;
    } catch {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    // Always resolve live status/role so suspension or role changes take effect immediately.
    request.user = await this.subjects.verify(userId);
    return true;
  }
}
