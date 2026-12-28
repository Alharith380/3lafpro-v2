import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Role } from '../../../../shared/domain/enums/roles.enum';
import { UserStatusEnum, UserStatusValue } from '../../domain/value-objects/user-status';

export class ListUsersDto {
  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ enum: UserStatusEnum })
  @IsOptional()
  @IsEnum(UserStatusEnum)
  status?: UserStatusValue;

  @ApiPropertyOptional({ description: 'بحث بالاسم أو الهاتف أو البريد أو الاسم المستعار أو الهوية' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'createdAt:desc | updatedAt:asc | fullName:asc', default: 'createdAt:desc' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sort?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: UserStatusEnum })
  @IsEnum(UserStatusEnum)
  status!: UserStatusValue;

  @ApiProperty({ description: 'سبب تغيير الحالة (يُسجَّل في سجل العمليات)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
