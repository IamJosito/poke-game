import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { SavedTeams } from '../models/saved-team.model';
import { CAPTURES_URL } from './capture.service';

export const SAVED_TEAMS_URL = `${CAPTURES_URL}/saved-teams`;

/**
 * The saved teams of the shiny token shop. Every call answers with all of them. 403 without the upgrade;
 * using one answers 409 `NONE_AVAILABLE`, `BOXES_FULL` or `ITEM_REPEATED` and changes nothing.
 */
@Injectable({ providedIn: 'root' })
export class SavedTeamService {
  private readonly http = inject(HttpClient);

  list(): Observable<SavedTeams> {
    return this.http.get<SavedTeams>(SAVED_TEAMS_URL);
  }

  /** Saves the team in that slot; without a name it keeps the one it had */
  save(slot: number, name?: string): Observable<SavedTeams> {
    return this.http.put<SavedTeams>(`${SAVED_TEAMS_URL}/${slot}`, name ? { name } : {});
  }

  rename(slot: number, name: string): Observable<SavedTeams> {
    return this.http.patch<SavedTeams>(`${SAVED_TEAMS_URL}/${slot}`, { name });
  }

  delete(slot: number): Observable<SavedTeams> {
    return this.http.delete<SavedTeams>(`${SAVED_TEAMS_URL}/${slot}`);
  }

  use(slot: number): Observable<SavedTeams> {
    return this.http.post<SavedTeams>(`${SAVED_TEAMS_URL}/${slot}/use`, {});
  }
}
