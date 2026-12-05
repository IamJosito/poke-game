import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { LoginRequest, RegisterRequest, Session, User } from '../models/auth.model';

export const AUTH_URL = '/api/auth';

/** Credentials travel over HTTPS; the API hashes the password and the email before storing them. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  login(request: LoginRequest): Observable<Session> {
    return this.http.post<Session>(`${AUTH_URL}/login`, request);
  }

  register(request: RegisterRequest): Observable<Session> {
    return this.http.post<Session>(`${AUTH_URL}/register`, request);
  }

  /** The session token is added by the auth interceptor. */
  logout(): Observable<unknown> {
    return this.http.post(`${AUTH_URL}/logout`, null);
  }

  me(): Observable<User> {
    return this.http.get<User>(`${AUTH_URL}/me`);
  }
}
