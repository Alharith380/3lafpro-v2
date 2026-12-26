import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma.service';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import {
  CreateUserInput,
  UpdateUserProfileInput,
  UserRecord,
  UserRepositoryPort,
} from '../../application/ports/user.repository.port';

@Injectable()
export class PrismaUserRepository extends UserRepositoryPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    try {
      return (await this.prisma.user.create({ data: input })) as unknown as UserRecord;
    } catch (e) {
      this.throwDuplicate(e);
    }
  }

  async findById(id: string): Promise<UserRecord | null> {
    return (await this.prisma.user.findUnique({ where: { id } })) as unknown as UserRecord | null;
  }

  async findByPhone(phone: string): Promise<UserRecord | null> {
    return (await this.prisma.user.findUnique({ where: { phone } })) as unknown as UserRecord | null;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return (await this.prisma.user.findUnique({ where: { email } })) as unknown as UserRecord | null;
  }

  async findByNationalId(nationalId: string): Promise<UserRecord | null> {
    return (await this.prisma.user.findUnique({ where: { nationalId } })) as unknown as UserRecord | null;
  }

  async findByDeviceId(deviceId: string): Promise<UserRecord | null> {
    return (await this.prisma.user.findUnique({ where: { deviceId } })) as unknown as UserRecord | null;
  }

  async updateProfile(id: string, input: UpdateUserProfileInput): Promise<UserRecord> {
    try {
      return (await this.prisma.user.update({ where: { id }, data: input })) as unknown as UserRecord;
    } catch (e) {
      this.throwDuplicate(e);
    }
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
  }

  async markActive(id: string): Promise<UserRecord> {
    return (await this.prisma.user.update({
      where: { id },
      data: { status: 'ACTIVE' },
    })) as unknown as UserRecord;
  }

  private throwDuplicate(e: unknown): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new AppError(ErrorCode.DUPLICATE_IDENTITY);
    }
    throw e;
  }
}
