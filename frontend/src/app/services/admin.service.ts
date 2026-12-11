import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AdminConfirmation, AdminUsersPage, AssignableRole } from '../models/admin.model';

export const ADMIN_URL = '/api/admin';

/** Accounts a page of the user list holds */
export const ADMIN_USERS_PAGE = 20;

/**
 * The admin panel. Every route needs an ADMIN, and all but the confirmation the password typed
 * again in this session: without it the API answers 428.
 */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  confirmation(): Observable<AdminConfirmation> {
    return this.http.get<AdminConfirmation>(`${ADMIN_URL}/confirm`);
  }

  /** A wrong password is a 400, never a 401, which would log the app out */
  confirm(password: string): Observable<AdminConfirmation> {
    return this.http.post<AdminConfirmation>(`${ADMIN_URL}/confirm`, { password });
  }

  users(query: string, offset = 0, limit = ADMIN_USERS_PAGE): Observable<AdminUsersPage> {
    return this.http.get<AdminUsersPage>(`${ADMIN_URL}/users`, {
      params: { query, offset, limit },
    });
  }

  changeRole(userId: number, role: AssignableRole): Observable<void> {
    return this.http.put<void>(`${ADMIN_URL}/users/${userId}/role`, { role });
  }
}
