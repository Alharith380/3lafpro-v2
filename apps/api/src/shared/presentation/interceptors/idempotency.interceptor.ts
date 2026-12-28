import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { Request, Response } from 'express';
import { catchError, Observable, of, tap, throwError } from 'rxjs';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { AppError } from '../../domain/errors/app.error';
import { ErrorCode } from '../../domain/errors/error-codes';
import { AuthUser } from '../../domain/types/auth-user';
import { IDEMPOTENT_KEY } from '../decorators/idempotent.decorator';

const IDEMPOTENCY_TTL_HOURS = 24;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IN_PROGRESS_STATUS = 0;
const WAIT_ATTEMPTS = 10;
const WAIT_INTERVAL_MS = 100;

interface IdempotencyWhere {
  key_userId_method_path: { key: string; userId: string; method: string; path: string };
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const required = this.reflector.getAllAndOverride<boolean>(IDEMPOTENT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return next.handle();

    const http = context.switchToHttp();
    const request = http.getRequest<Request & { user?: AuthUser }>();
    const response = http.getResponse<Response>();

    const keyHeader = request.header('Idempotency-Key') ?? request.header('idempotency-key');
    const key = keyHeader?.trim();
    if (!key || !UUID_RE.test(key)) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, 'مفتاح منع التكرار مطلوب بصيغة UUID', {
        fields: { 'Idempotency-Key': ['مفتاح منع التكرار مطلوب بصيغة UUID'] },
      });
    }
    const userId = request.user?.id ?? 'anonymous';
    const method = request.method.toUpperCase();
    const path = request.originalUrl.split('?')[0];
    const requestHash = this.hashRequest(request.body);
    const where: IdempotencyWhere = {
      key_userId_method_path: { key, userId, method, path },
    };
    const expiresAt = new Date(Date.now() + IDEMPOTENCY_TTL_HOURS * 60 * 60 * 1000);

    // Reserve the key atomically before executing the handler to block concurrent double execution.
    let recordId: string;
    try {
      const created = await this.prisma.idempotencyRecord.create({
        data: {
          key,
          userId,
          method,
          path,
          requestHash,
          statusCode: IN_PROGRESS_STATUS,
          responseBody: Prisma.JsonNull,
          expiresAt,
        },
      });
      recordId = created.id;
    } catch (e) {
      if (!this.isUniqueConflict(e)) throw e;
      const existing = await this.waitForCompletion(where);
      if (!existing || existing.statusCode === IN_PROGRESS_STATUS) {
        throw new AppError(ErrorCode.RATE_LIMITED, undefined, { resendAfterSeconds: 2 });
      }
      if (existing.requestHash !== requestHash) {
        throw new AppError(ErrorCode.IDEMPOTENCY_CONFLICT);
      }
      response.status(existing.statusCode);
      return of(existing.responseBody ?? null);
    }

    return next.handle().pipe(
      tap((body) => {
        // Capture the final HTTP status (e.g. 201 from @HttpCode) once Express writes the response.
        response.once('finish', () => {
          void this.complete(recordId, response.statusCode, body);
        });
      }),
      catchError((err: unknown) => {
        // Never cache failures: release the reservation so the client can safely retry.
        void this.release(recordId);
        return throwError(() => err);
      }),
    );
  }

  private async waitForCompletion(where: IdempotencyWhere): Promise<Record<string, any> | null> {
    for (let i = 0; i < WAIT_ATTEMPTS; i++) {
      const record = (await this.prisma.idempotencyRecord.findUnique({ where })) as Record<string, any> | null;
      if (!record || record.statusCode !== IN_PROGRESS_STATUS) return record;
      await new Promise((resolve) => setTimeout(resolve, WAIT_INTERVAL_MS));
    }
    return null;
  }

  private async complete(recordId: string, statusCode: number, body: unknown): Promise<void> {
    try {
      await this.prisma.idempotencyRecord.update({
        where: { id: recordId },
        data: { statusCode, responseBody: this.toJsonValue(body) },
      });
    } catch {
      // Reservation already released or expired; no cached response to complete.
    }
  }

  private async release(recordId: string): Promise<void> {
    try {
      await this.prisma.idempotencyRecord.delete({ where: { id: recordId } });
    } catch {
      // Ignore cleanup errors.
    }
  }

  private isUniqueConflict(e: unknown): boolean {
    return (
      (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') ||
      (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P2002')
    );
  }

  private hashRequest(body: unknown): string {
    const normalized = this.stableStringify(body ?? {});
    return createHash('sha256').update(normalized).digest('hex');
  }

  private stableStringify(value: unknown): string {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map((v) => this.stableStringify(v)).join(',')}]`;
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${this.stableStringify(obj[k])}`).join(',')}}`;
  }

  private toJsonValue(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
    if (value === undefined || value === null) return Prisma.JsonNull;
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }
}
