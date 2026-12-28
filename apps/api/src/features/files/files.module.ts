import { Module } from '@nestjs/common';
import {
  FilesService,
  FILE_REPOSITORY,
  STORAGE_PORT,
} from './application/files.service';
import { LocalStorageAdapter } from './infrastructure/local-storage.adapter';
import { PrismaFileRepository } from './infrastructure/persistence/prisma-file.repository';
import { FilesController } from './presentation/files.controller';

@Module({
  controllers: [FilesController],
  providers: [
    FilesService,
    LocalStorageAdapter,
    { provide: STORAGE_PORT, useExisting: LocalStorageAdapter },
    { provide: FILE_REPOSITORY, useClass: PrismaFileRepository },
  ],
  exports: [FilesService],
})
export class FilesModule {}
