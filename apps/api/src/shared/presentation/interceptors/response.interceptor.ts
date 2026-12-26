import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';
import { PaginatedResult, SuccessResponse } from '../../domain/types/api-response';

function isSuccessEnvelope(value: unknown): value is SuccessResponse<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { success?: unknown }).success === true &&
    'data' in (value as object)
  );
}

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<SuccessResponse<unknown>> {
    return next.handle().pipe(
      map((value): SuccessResponse<unknown> => {
        if (isSuccessEnvelope(value)) return value;
        if (value instanceof PaginatedResult) {
          return { success: true, data: value.items, meta: value.meta };
        }
        return { success: true, data: value === undefined ? null : value };
      }),
    );
  }
}
