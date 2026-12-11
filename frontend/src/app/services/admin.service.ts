import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminChangeResult,
  AdminConfirmation,
  AdminHistoryFilter,
  AdminHistoryPage,
  AdminItemChange,
  AdminMoneyChange,
  AdminPokemonGift,
  AdminUsersPage,
  AssignableRole,
} from '../models/admin.model';

export const ADMIN_URL = '/api/admin';

/** Accounts a page of the user list holds */
export const ADMIN_USERS_PAGE = 20;

/** Changes a page of the history holds */
export const ADMIN_HISTORY_PAGE = 20;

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

  changeItem(userId: number, change: AdminItemChange): Observable<AdminChangeResult> {
    return this.http.post<AdminChangeResult>(`${ADMIN_URL}/users/${userId}/items`, change);
  }

  changeMoney(userId: number, change: AdminMoneyChange): Observable<AdminChangeResult> {
    return this.http.post<AdminChangeResult>(`${ADMIN_URL}/users/${userId}/money`, change);
  }

  /** A legendary the account already has is a 409 */
  addPokemon(userId: number, gift: AdminPokemonGift): Observable<void> {
    return this.http.post<void>(`${ADMIN_URL}/users/${userId}/pokemon`, gift);
  }

  /** Locks everything again and empties the inventory, the wallet and the Box of another account */
  reset(userId: number): Observable<void> {
    return this.http.post<void>(`${ADMIN_URL}/users/${userId}/reset`, {});
  }

  /** Only for the admin's own account */
  setAlwaysShiny(enabled: boolean): Observable<void> {
    return this.http.put<void>(`${ADMIN_URL}/me/always-shiny`, { enabled });
  }

  unlockAll(): Observable<void> {
    return this.http.post<void>(`${ADMIN_URL}/me/unlock-all`, {});
  }

  lockAll(): Observable<void> {
    return this.http.post<void>(`${ADMIN_URL}/me/lock-all`, {});
  }

  history(
    filter: AdminHistoryFilter,
    before: string | number | null = null,
    limit = ADMIN_HISTORY_PAGE,
  ): Observable<AdminHistoryPage> {
    return this.http.get<AdminHistoryPage>(`${ADMIN_URL}/history`, {
      params: {
        admin: filter.admin,
        target: filter.target,
        limit,
        ...(before === null ? {} : { before }),
      },
    });
  }
}
