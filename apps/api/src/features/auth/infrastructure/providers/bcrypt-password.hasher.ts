import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { PasswordHasherPort } from '../../application/ports/password-hasher.port';

@Injectable()
export class BcryptPasswordHasher extends PasswordHasherPort {
  async hash(plain: string): Promise<string> {
    if (Buffer.byteLength(plain, 'utf8') > 72) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, undefined, {
        fields: { password: ['كلمة السر طويلة جداً'] },
      });
    }
    return bcrypt.hash(plain, 10);
  }

  async compare(plain: string, hash: string): Promise<boolean> {
    // bcrypt 6 rejects inputs over 72 bytes; treat them as invalid instead of returning 500.
    if (Buffer.byteLength(plain, 'utf8') > 72) return false;
    return bcrypt.compare(plain, hash);
  }
}
