import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Gyms, LeagueRun } from '../models/gym.model';

export const GYMS_URL = '/api/gyms';
export const LEAGUE_URL = `${GYMS_URL}/league`;

/** The server has the leaders and says which ones are beaten; they are fought in `BattleService` */
@Injectable({ providedIn: 'root' })
export class GymService {
  private readonly http = inject(HttpClient);

  gyms(): Observable<Gyms> {
    return this.http.get<Gyms>(GYMS_URL);
  }

  /**
   * Enters the league with those copies, in their order, which draws the rivals. 409 `LEAGUE_CLOSED`
   * without the 8 medals and `LEAGUE_RUNNING` when already in it; for the team, as against a leader
   */
  enterLeague(team: readonly number[]): Observable<LeagueRun> {
    return this.http.post<LeagueRun>(LEAGUE_URL, { team });
  }

  /** Leaves the league, with the battles won in it and the one halfway. 409 when not in it */
  leaveLeague(): Observable<unknown> {
    return this.http.delete(LEAGUE_URL);
  }
}
