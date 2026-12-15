import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import type { MetricsService } from '../observability/metrics.service';
import type { RequestWithContext } from './http-security.middleware';

/**
 * Normalizes all NestJS and unexpected runtime errors into a consistent JSON envelope
 * without leaking stack traces, SQL internals, or host file paths.
 */
@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly metrics: MetricsService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<RequestWithContext>();
    const requestId = req.requestId || 'unknown';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected server error occurred.';
    let errorName = 'Internal Server Error';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const obj = body as Record<string, unknown>;
        if (Array.isArray(obj.message)) {
          message = String(obj.message[0] ?? message);
        } else if (typeof obj.message === 'string') {
          message = obj.message;
        }
        if (typeof obj.error === 'string') {
          errorName = obj.error;
        }
      }
      if (statusCode === 400) errorName = 'Bad Request';
      else if (statusCode === 401) errorName = 'Unauthorized';
      else if (statusCode === 403) errorName = 'Forbidden';
      else if (statusCode === 404) errorName = 'Not Found';
      else if (statusCode === 409) errorName = 'Conflict';
      else if (statusCode === 429) errorName = 'Too Many Requests';
    } else if (exception instanceof Error) {
      this.metrics.logStructured('error', 'http.unhandled_exception', {
        requestId,
        path: req.originalUrl?.split('?')[0],
        method: req.method,
        errorName: exception.name,
        errorMessage: exception.message,
      });
    }

    if (!res.headersSent) {
      res.status(statusCode).json({
        statusCode,
        error: errorName,
        message,
        requestId,
        timestamp: new Date().toISOString(),
      });
    }
  }
}
