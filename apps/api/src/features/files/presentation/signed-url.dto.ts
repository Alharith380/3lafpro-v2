import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** معاملات الرابط الموقّع محلياً (upload|content) — ليست جزءاً من العقد. */
export class SignedUrlDto {
  @ApiProperty({ description: 'انتهاء الصلاحية (epoch ms)' })
  @IsString()
  @IsNotEmpty()
  exp!: string;

  @ApiProperty({ description: 'توقيع HMAC-SHA256' })
  @IsString()
  @IsNotEmpty()
  sig!: string;

  @ApiPropertyOptional({ description: 'نوع المحتوى (في رابط القراءة فقط)' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  mime?: string;
}
