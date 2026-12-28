import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { AuditService } from '../../application/audit.service';
import { AppError } from '../../../../shared/domain/errors/app.error';
import { ErrorCode } from '../../../../shared/domain/errors/error-codes';
import { AUDIT_KEY, AuditMetadata } from '../decorators/audit.decorator';
import { AuditedRequest } from '../audit-request';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<AuditMetadata | undefined>(AUDIT_KEY, context.getHandler());
    if (!meta || context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<AuditedRequest>();

    return next.handle().pipe(
      switchMap(async (result: unknown) => {
        // مسار موسوم 🔐 بدون منفّذ موثّق: لا كشف بلا سجل (فشل مغلق).
        if (!request.user?.id) {
          throw new AppError(ErrorCode.FORBIDDEN);
        }

        const details = request.auditDetails ?? {};
        await this.audit.log({
          actorId: request.user.id,
          actorRole: request.user.role ?? null,
          action: meta.action,
          entityType: meta.entityType,
          entityId: this.entityIdOf(meta, request, result),
          from: details.from ?? null,
          to: details.to ?? null,
          metadata: details.metadata ?? null,
        });

        return result;
      }),
    );
  }

  private entityIdOf(meta: AuditMetadata, request: AuditedRequest, result: unknown): string | null {
    const param = meta.entityIdParam ?? 'id';
    const fromParams = request.params?.[param];
    if (typeof fromParams === 'string' && fromParams.length > 0) return fromParams;

    if (result && typeof result === 'object' && 'id' in result) {
      const id = (result as { id?: unknown }).id;
      if (typeof id === 'string') return id;
    }

    return null;
  }
}
