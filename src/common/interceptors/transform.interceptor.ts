import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface Response<T> {
  success: boolean;
  data: T;
  message: string;
  timestamp: Date;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, Response<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<Response<T>> {
    const now = new Date();
    
    return next.handle().pipe(
      map((data) => {
        if (data && typeof data === 'object' && 'data' in data && 'message' in data) {
          return {
            success: true,
            data: data.data,
            message: data.message,
            timestamp: now,
          };
        }

        return {
          success: true,
          data: data,
          message: 'Success',
          timestamp: now,
        };
      }),
    );
  }
}