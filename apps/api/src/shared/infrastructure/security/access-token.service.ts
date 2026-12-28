import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sign, verify, JwtPayload } from 'jsonwebtoken';
import { Role } from '../../domain/enums/roles.enum';
import { AuthUser } from '../../domain/types/auth-user';

export interface AccessTokenPayload extends JwtPayload {
  sub: string;
  role: Role;
}

@Injectable()
export class AccessTokenService {
  private readonly secret: string;
  private readonly ttlSeconds: number;

  constructor(config: ConfigService) {
    this.secret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
    this.ttlSeconds = config.getOrThrow<number>('JWT_ACCESS_TTL_SECONDS');
  }

  sign(user: AuthUser): string {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role };
    return sign(payload, this.secret, { expiresIn: this.ttlSeconds });
  }

  verify(token: string): AccessTokenPayload {
    const payload = verify(token, this.secret, { algorithms: ['HS256'] }) as AccessTokenPayload;
    if (typeof payload.sub !== 'string' || typeof payload.role !== 'string') {
      throw new Error('Invalid access token payload');
    }
    return payload;
  }

  get expiresInSeconds(): number {
    return this.ttlSeconds;
  }
}
