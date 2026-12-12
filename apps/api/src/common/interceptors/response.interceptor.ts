import crypto from 'node:crypto';
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, map } from 'rxjs';

export interface PaginatedPayload<T> {
  items: T;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { requestId?: string }>();
    const response = http.getResponse<Response>();

    const requestId =
      (request.headers['x-request-id'] as string | undefined) ?? `req_${crypto.randomBytes(6).toString('hex')}`;
    request.requestId = requestId;
    response.setHeader('x-request-id', requestId);

    return next.handle().pipe(
      map((result) => {
        // Biarkan streaming/file response apa adanya
        if (response.headersSent) {
          return result;
        }
        if (result && typeof result === 'object' && 'success' in result) {
          return result;
        }
        if (
          result &&
          typeof result === 'object' &&
          'items' in result &&
          'meta' in result &&
          Object.keys(result).length === 2
        ) {
          const paginated = result as PaginatedPayload<unknown>;
          return {
            success: true,
            data: paginated.items,
            meta: paginated.meta,
          };
        }
        return {
          success: true,
          data: result,
        };
      }),
    );
  }
}
