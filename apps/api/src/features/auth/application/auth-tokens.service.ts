import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { AccessTokenService } from '../../../shared/infrastructure/security/access-token.service';
import { Role } from '../../../shared/domain/enums/roles.enum';
import { RefreshTokenRepositoryPort } from './ports/refresh-token.repository.port';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class AuthTokensService {
  private readonly refreshTtlDays: number;

  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenRepositoryPort,
    private readonly config: ConfigService,
  ) {
    this.refreshTtlDays = this.config.get<number>('JWT_REFRESH_TTL_DAYS') ?? 30;
  }

  async issue(userId: string, role: Role, familyId: string = randomUUID()): Promise<IssuedTokens> {
    const accessToken = this.accessTokens.sign({ id: userId, role });
    const refreshToken = randomBytes(48).toString('hex');
    const tokenHash = this.hash(refreshToken);
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.refreshTokens.create({ userId, tokenHash, familyId, expiresAt });

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTokens.expiresInSeconds,
    };
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  get refreshExpiry(): Date {
    return new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);
  }
}
