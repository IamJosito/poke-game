import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ArcadeScore, FinishedGame, Ranking } from '../models/arcade.model';

export const ARCADE_URL = '/api/arcade';

/** The server counts the arcade: the browser only tells it what happened */
@Injectable({ providedIn: 'root' })
export class ArcadeService {
  private readonly http = inject(HttpClient);

  registerCapture(): Observable<ArcadeScore> {
    return this.http.post<ArcadeScore>(`${ARCADE_URL}/captures`, null);
  }

  /** Ends the streak and the game, which the server pays */
  registerEscape(): Observable<FinishedGame> {
    return this.http.post<FinishedGame>(`${ARCADE_URL}/escapes`, null);
  }

  /** The player left the game, which the server pays; the streak goes on */
  finish(): Observable<FinishedGame> {
    return this.http.post<FinishedGame>(`${ARCADE_URL}/finish`, null);
  }

  ranking(): Observable<Ranking> {
    return this.http.get<Ranking>(`${ARCADE_URL}/ranking`);
  }
}
