import { Global, Module } from '@nestjs/common';
import { AccessTokenService } from './access-token.service';
import { OtpCodeHasher } from './otp-code.hasher';
import { TokenSubjectVerifier } from './token-subject.verifier';

@Global()
@Module({
  providers: [AccessTokenService, OtpCodeHasher, TokenSubjectVerifier],
  exports: [AccessTokenService, OtpCodeHasher, TokenSubjectVerifier],
})
export class SecurityModule {}
