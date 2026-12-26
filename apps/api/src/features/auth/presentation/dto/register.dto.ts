import { IsEmail, IsEnum, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../../../shared/domain/enums/roles.enum';

export class RegisterDto {
  @ApiProperty({ enum: [Role.FARMER, Role.TRADER, Role.MILL, Role.MILK_TRADER, Role.INVESTOR] })
  @IsEnum(Role)
  role!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName!: string;

  @IsString()
  @Matches(/^\+?[0-9\s\-()]{7,24}$/)
  phone!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/)
  password!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  region!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9\-]{5,32}$/)
  nationalId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  deviceId!: string;
}
