import { Module } from '@nestjs/common';
import { AuthTokensService } from './auth-tokens.service';
import { ChangePasswordCommand } from './commands/change-password.command';
import { ForgotPasswordCommand } from './commands/forgot-password.command';
import { LoginCommand } from './commands/login.command';
import { LogoutCommand } from './commands/logout.command';
import { RefreshTokenCommand } from './commands/refresh-token.command';
import { RegisterUserCommand } from './commands/register-user.command';
import { ResetPasswordCommand } from './commands/reset-password.command';
import { SendOtpCommand } from './commands/send-otp.command';
import { UpdateMeCommand } from './commands/update-me.command';
import { VerifyOtpCommand } from './commands/verify-otp.command';
import { AliasGeneratorPort } from './ports/alias-generator.port';
import { OtpRepositoryPort } from './ports/otp.repository.port';
import { PasswordHasherPort } from './ports/password-hasher.port';
import { RefreshTokenRepositoryPort } from './ports/refresh-token.repository.port';
import { UserRepositoryPort } from './ports/user.repository.port';
import { GetMeQuery } from './queries/get-me.query';
import { AuthInfrastructureModule } from '../infrastructure/auth.infrastructure.module';

@Module({
  imports: [AuthInfrastructureModule],
  providers: [
    AuthTokensService,
    RegisterUserCommand,
    SendOtpCommand,
    VerifyOtpCommand,
    LoginCommand,
    RefreshTokenCommand,
    LogoutCommand,
    ForgotPasswordCommand,
    ResetPasswordCommand,
    GetMeQuery,
    UpdateMeCommand,
    ChangePasswordCommand,
  ],
  exports: [
    AuthTokensService,
    RegisterUserCommand,
    SendOtpCommand,
    VerifyOtpCommand,
    LoginCommand,
    RefreshTokenCommand,
    LogoutCommand,
    ForgotPasswordCommand,
    ResetPasswordCommand,
    GetMeQuery,
    UpdateMeCommand,
    ChangePasswordCommand,
  ],
})
export class AuthApplicationModule {}
