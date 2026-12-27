import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Tournament, TournamentEnd, TournamentRun } from '../models/tournament.model';

export const TOURNAMENT_URL = '/api/tournament';

/** The server draws the tournament and plays the battles nobody sees; the others, in `BattleService` */
@Injectable({ providedIn: 'root' })
export class TournamentService {
  private readonly http = inject(HttpClient);

  tournament(): Observable<Tournament> {
    return this.http.get<Tournament>(TOURNAMENT_URL);
  }

  /** Draws one. 409 `TOURNAMENT_CLOSED` without the 8 medals and `TOURNAMENT_RUNNING` when already in one */
  start(): Observable<TournamentRun> {
    return this.http.post<TournamentRun>(TOURNAMENT_URL, null);
  }

  /** Leaves it, which is losing it, also the battle halfway. 409 `NO_TOURNAMENT` when in none */
  leave(): Observable<TournamentEnd> {
    return this.http.delete<TournamentEnd>(TOURNAMENT_URL);
  }
}
