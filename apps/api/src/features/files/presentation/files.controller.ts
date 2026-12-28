import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AppError } from '../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../shared/domain/errors/error-codes';
import { AuthUser } from '../../../shared/domain/types/auth-user';
import { Public } from '../../../shared/presentation/decorators/public.decorator';
import { MAX_FILE_SIZE_BYTES } from '../domain/file.policy';
import { FilesService } from '../application/files.service';
import { LocalStorageAdapter } from '../infrastructure/local-storage.adapter';
import { CreateUploadUrlDto } from './create-upload-url.dto';
import { SignedUrlDto } from './signed-url.dto';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(
    private readonly filesService: FilesService,
    private readonly storage: LocalStorageAdapter,
  ) {}

  @Post('upload-url')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'إصدار رابط رفع مباشر موقّع وقصير العمر' })
  createUploadUrl(@Req() req: AuthenticatedRequest, @Body() body: CreateUploadUrlDto) {
    return this.filesService.createUploadUrl({
      ...body,
      userId: this.requireUser(req).id,
    });
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'تأكيد رفع الملف بعد الرفع المباشر' })
  confirmUpload(@Req() req: AuthenticatedRequest, @Param('id') fileId: string) {
    const user = this.requireUser(req);
    return this.filesService.confirmUpload({ fileId, userId: user.id, role: user.role });
  }

  @Get(':id')
  @ApiOperation({ summary: 'ملف موقّع مؤقتاً — مالكه أو الإدارة' })
  getFile(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const user = this.requireUser(req);
    return this.filesService.getFile({ fileId: id, userId: user.id, role: user.role });
  }

  /**
   * مساعد التخزين المحلي (مثل PUT /mock-upload في الـ Mock):
   * يقبل الرفع المباشر برابط موقّع. يُلغى عند الانتقال لمزوّد سحابي.
   */
  @Public()
  @Put('local-upload/:storageKey')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'استقبال الرفع المباشر (محوّل التخزين المحلي فقط)' })
  async localUpload(
    @Param('storageKey') storageKey: string,
    @Query() query: SignedUrlDto,
    @Req() req: Request,
  ) {
    if (!this.storage.verifySignedUrl('upload', storageKey, Number(query.exp), query.sig)) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    if (req.is('application/json')) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, 'محتوى الرفع يجب أن يكون الملف نفسه');
    }

    await this.storage.putObject(storageKey, req, MAX_FILE_SIZE_BYTES);
    return { ok: true };
  }

  /** قراءة الملف عبر رابط موقّع (التوقيع يربط النوع والصلاحية بالمفتاح). */
  @Public()
  @Get('content/:storageKey')
  @ApiOperation({ summary: 'محتوى الملف عبر الرابط الموقّع المؤقت' })
  async content(
    @Param('storageKey') storageKey: string,
    @Query() query: SignedUrlDto,
    @Res() res: Response,
  ) {
    if (
      !query.mime ||
      !this.storage.verifySignedUrl('download', storageKey, Number(query.exp), query.sig, query.mime)
    ) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }

    const object = await this.storage.getObject(storageKey);
    if (!object) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }

    res.setHeader('Content-Type', query.mime);
    res.setHeader('Content-Length', String(object.sizeBytes));
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, max-age=600');
    object.stream.pipe(res);
  }

  private requireUser(req: AuthenticatedRequest): AuthUser {
    if (!req.user?.id) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }
    return req.user;
  }
}
