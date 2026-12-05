import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessionStorageService } from '../services/session-storage.service';

/**
 * Sends the session token to our API. When the API rejects it (expired or logged out
 * elsewhere), the session is dropped and the user is taken to the login page.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(SessionStorageService);
  const router = inject(Router);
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
        router.navigateByUrl('/login');
      }
      return throwError(() => error);
    }),
  );
};
