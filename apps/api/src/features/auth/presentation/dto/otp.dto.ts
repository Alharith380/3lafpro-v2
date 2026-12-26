import { IsEnum, IsString, Matches } from 'class-validator';

export class SendOtpDto {
  @IsString()
  @Matches(/^\+?[0-9\s\-()]{7,24}$/)
  phone!: string;

  @IsEnum(['REGISTER', 'RESET'])
  purpose!: 'REGISTER' | 'RESET';
}

export class VerifyOtpDto {
  @IsString()
  @Matches(/^\+?[0-9\s\-()]{7,24}$/)
  phone!: string;

  @IsString()
  @Matches(/^\d{4,8}$/)
  code!: string;

  @IsEnum(['REGISTER', 'RESET'])
  purpose!: 'REGISTER' | 'RESET';
}
