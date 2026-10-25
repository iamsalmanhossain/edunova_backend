import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import type { Response } from 'express';

export interface ApiResponse<T> {
  success: boolean;
  statusCode: number;
  message?: string;
  data: T;
  meta?: Record<string, any>;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    const ctx = context.switchToHttp();
    const response = ctx.getResponse<Response>();

    return next.handle().pipe(
      map((res) => {
        const statusCode = response.statusCode || 200;

        // If response is already an object
        if (res && typeof res === 'object' && !Array.isArray(res)) {
          // If response already has { success, data, ... }
          if ('data' in res && 'success' in res) {
            return {
              success: true,
              statusCode,
              ...(res.message && { message: res.message }),
              data: res.data,
              ...(res.meta && { meta: res.meta }),
            };
          }

          // If response is { success, message, ...rest } without explicit 'data' property
          if ('success' in res && 'message' in res) {
            const { success: _s, message, ...rest } = res;
            const hasRestKeys = Object.keys(rest).length > 0;
            return {
              success: true,
              statusCode,
              message,
              data: (hasRestKeys ? rest : null) as any,
            };
          }
        }

        // Standard wrapping for all other payloads
        return {
          success: true,
          statusCode,
          data: res ?? null,
        };
      }),
    );
  }
}
