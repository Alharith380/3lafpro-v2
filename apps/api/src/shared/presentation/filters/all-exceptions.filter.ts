import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';
import { AppError } from '../../domain/errors/app.error';
import { ERROR_HTTP_STATUS, ERROR_MESSAGES_AR, ErrorCode } from '../../domain/errors/error-codes';
import { ErrorResponse } from '../../domain/types/api-response';

const ERROR_CODES = new Set<string>(Object.values(ErrorCode));

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, code, message, details } = this.normalize(exception);

    const body: ErrorResponse = {
      success: false,
      error: { code, message },
    };
    if (details && Object.keys(details).length > 0) {
      body.error.details = details;
    }

    if (code === ErrorCode.RATE_LIMITED && typeof details?.resendAfterSeconds === 'number') {
      response.setHeader('Retry-After', String(details.resendAfterSeconds));
    }

    response.status(status).json(body);
  }

  private normalize(exception: unknown): {
    status: number;
    code: string;
    message: string;
    details?: Record<string, unknown>;
  } {
    if (exception instanceof AppError) {
      return {
        status: exception.status,
        code: exception.code,
        message: exception.message,
        details: exception.details,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      const body = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
      const hasContractCode = typeof body.code === 'string' && ERROR_CODES.has(body.code);
      const code = hasContractCode ? (body.code as ErrorCode) : this.codeForStatus(status);
      const details = typeof body.details === 'object' && body.details !== null
        ? (body.details as Record<string, unknown>)
        : this.validationDetails(code, body);
      const message = hasContractCode && typeof body.message === 'string'
        ? body.message
        : ERROR_MESSAGES_AR[code];

      return { status: ERROR_HTTP_STATUS[code] ?? status, code, message, details };
    }

    this.logger.error('Unhandled exception', exception instanceof Error ? exception.stack : String(exception));
    return {
      status: ERROR_HTTP_STATUS[ErrorCode.INTERNAL_ERROR],
      code: ErrorCode.INTERNAL_ERROR,
      message: ERROR_MESSAGES_AR[ErrorCode.INTERNAL_ERROR]!,
    };
  }

  private codeForStatus(status: number): ErrorCode {
    switch (status) {
      case 400:
      case 413:
      case 415:
        return ErrorCode.VALIDATION_ERROR;
      case 401:
        return ErrorCode.UNAUTHORIZED;
      case 403:
        return ErrorCode.FORBIDDEN;
      case 404:
        return ErrorCode.NOT_FOUND;
      case 409:
        return ErrorCode.CONFLICT;
      case 429:
        return ErrorCode.RATE_LIMITED;
      default:
        return ErrorCode.INTERNAL_ERROR;
    }
  }

  private validationDetails(
    code: ErrorCode,
    body: Record<string, unknown>,
  ): Record<string, unknown> | undefined {
    if (code === ErrorCode.VALIDATION_ERROR && Array.isArray(body.message)) {
      return { fields: { body: body.message } };
    }
    return undefined;
  }
}
