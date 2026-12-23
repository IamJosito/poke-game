import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminBatch,
  AdminBatchResult,
  AdminConfirmation,
  AdminHistoryFilter,
  AdminHistoryPage,
  AdminOwnedObjects,
  AdminSentBatches,
  AdminUsersPage,
  AssignableRole,
  GivePokemonRequest,
  BatchSet,
  BatchSetDraft,
  BatchSets,
  StartingBatch,
  TesterApplyResult,
  TesterSets,
} from '../models/admin.model';
import { withLevels } from '../shared/resources/resource-view';

export const ADMIN_URL = '/api/admin';

/** What a TESTER may do, which needs no password typed again */
export const TESTER_URL = '/api/tester';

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

  /** The items to hold the account has, but the berries: there is only one of each to give */
  ownedObjects(userId: number): Observable<AdminOwnedObjects> {
    return this.http.get<AdminOwnedObjects>(`${ADMIN_URL}/users/${userId}/items`);
  }

  /** Gives or takes everything at once: one line of the history and one gift for the account */
  sendBatch(userId: number, batch: AdminBatch): Observable<AdminBatchResult> {
    return this.http.post<AdminBatchResult>(
      `${ADMIN_URL}/users/${userId}/batch`,
      batch.operation === 'give' ? { ...batch, resources: withLevels(batch.resources) } : batch,
    );
  }

  /** Gives copies of a Pokémon with all the data the admin chose; the API answers 201 */
  givePokemon(userId: number, request: GivePokemonRequest): Observable<void> {
    return this.http.post<void>(`${ADMIN_URL}/users/${userId}/pokemon`, request);
  }

  /** The last batch of each account */
  sentBatches(): Observable<AdminSentBatches> {
    return this.http.get<AdminSentBatches>(`${ADMIN_URL}/batches`);
  }

  sets(): Observable<BatchSets> {
    return this.http.get<BatchSets>(`${ADMIN_URL}/sets`);
  }

  createSet(draft: BatchSetDraft): Observable<BatchSet> {
    return this.http.post<BatchSet>(`${ADMIN_URL}/sets`, {
      ...draft,
      resources: withLevels(draft.resources),
    });
  }

  updateSet(id: number, draft: BatchSetDraft): Observable<BatchSet> {
    return this.http.put<BatchSet>(`${ADMIN_URL}/sets/${id}`, {
      ...draft,
      resources: withLevels(draft.resources),
    });
  }

  deleteSet(id: number): Observable<void> {
    return this.http.delete<void>(`${ADMIN_URL}/sets/${id}`);
  }

  /** Gives the resources of a set to the admin's own account */
  applySet(id: number): Observable<AdminBatchResult> {
    return this.http.post<AdminBatchResult>(`${ADMIN_URL}/sets/${id}/apply`, {});
  }

  /** The sets a TESTER may apply now, with the uses left of each */
  testerSets(): Observable<TesterSets> {
    return this.http.get<TesterSets>(`${TESTER_URL}/sets`);
  }

  /** Spends one use of a set on the TESTER's own account */
  applyTesterSet(id: number): Observable<TesterApplyResult> {
    return this.http.post<TesterApplyResult>(`${TESTER_URL}/sets/${id}/apply`, {});
  }

  startingBatch(): Observable<StartingBatch> {
    return this.http.get<StartingBatch>(`${ADMIN_URL}/starting-batch`);
  }

  saveStartingBatch(batch: StartingBatch): Observable<StartingBatch> {
    return this.http.put<StartingBatch>(`${ADMIN_URL}/starting-batch`, {
      ...batch,
      resources: withLevels(batch.resources),
    });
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
