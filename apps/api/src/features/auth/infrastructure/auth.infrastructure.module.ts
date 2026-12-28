import { Module } from '@nestjs/common';
import { AliasGeneratorPort } from '../application/ports/alias-generator.port';
import { OtpRepositoryPort } from '../application/ports/otp.repository.port';
import { PasswordHasherPort } from '../application/ports/password-hasher.port';
import { RefreshTokenRepositoryPort } from '../application/ports/refresh-token.repository.port';
import { UserRepositoryPort } from '../application/ports/user.repository.port';
import { PrismaOtpRepository } from './persistence/prisma-otp.repository';
import { PrismaRefreshTokenRepository } from './persistence/prisma-refresh-token.repository';
import { PrismaUserRepository } from './persistence/prisma-user.repository';
import { BcryptPasswordHasher } from './providers/bcrypt-password.hasher';
import { DefaultAliasGenerator } from './providers/default-alias.generator';

@Module({
  providers: [
    { provide: UserRepositoryPort, useClass: PrismaUserRepository },
    { provide: RefreshTokenRepositoryPort, useClass: PrismaRefreshTokenRepository },
    { provide: OtpRepositoryPort, useClass: PrismaOtpRepository },
    { provide: PasswordHasherPort, useClass: BcryptPasswordHasher },
    { provide: AliasGeneratorPort, useClass: DefaultAliasGenerator },
  ],
  exports: [
    UserRepositoryPort,
    RefreshTokenRepositoryPort,
    OtpRepositoryPort,
    PasswordHasherPort,
    AliasGeneratorPort,
  ],
})
export class AuthInfrastructureModule {}
