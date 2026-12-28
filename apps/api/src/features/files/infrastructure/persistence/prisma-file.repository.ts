import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service';
import { FileEntity } from '../../domain/file.entity';
import { FileRepository } from '../../domain/file.repository';

@Injectable()
export class PrismaFileRepository implements FileRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(file: FileEntity): Promise<FileEntity> {
    const row = await this.prisma.file.create({
      data: {
        id: file.id,
        userId: file.userId,
        purpose: file.purpose,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        storageKey: file.storageKey,
        status: file.status,
        expiresAt: file.expiresAt,
      },
    });
    return this.toEntity(row);
  }

  async findById(id: string): Promise<FileEntity | null> {
    const row = await this.prisma.file.findUnique({ where: { id } });
    return row ? this.toEntity(row) : null;
  }

  async update(file: FileEntity): Promise<FileEntity> {
    const row = await this.prisma.file.update({
      where: { id: file.id },
      data: { status: file.status, expiresAt: file.expiresAt },
    });
    return this.toEntity(row);
  }

  private toEntity(row: {
    id: string;
    userId: string;
    purpose: FileEntity['purpose'];
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    status: FileEntity['status'];
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
  }): FileEntity {
    return { ...row };
  }
}
