import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { SessionStorageService } from '../services/session-storage.service';

/**
 * Sends the session token to our API. When the API rejects it (expired or logged out
 * elsewhere), the session is dropped and the user goes on playing without an account.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(SessionStorageService);
  const token = session.token();

  if (!request.url.startsWith('/api/') || !token) {
    return next(request);
  }

  const authorized = request.headers.has('Authorization')
    ? request
    : request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

  return next(authorized).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && session.token() === token) {
        session.clear();
      }
      return throwError(() => error);
    }),
  );
};
