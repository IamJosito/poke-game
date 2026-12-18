import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ArcadeResult, Ranking } from '../models/arcade.model';

export const ARCADE_URL = '/api/arcade';

/** The server counts the arcade: the browser only tells it what happened */
@Injectable({ providedIn: 'root' })
export class ArcadeService {
  private readonly http = inject(HttpClient);

  /** Counts a capture of the Pokémon `pokemonId`, which the server pays at once */
  registerCapture(pokemonId: number): Observable<ArcadeResult> {
    return this.http.post<ArcadeResult>(`${ARCADE_URL}/captures`, { pokemonId });
  }

  /** Ends the streak and the game */
  registerEscape(): Observable<ArcadeResult> {
    return this.http.post<ArcadeResult>(`${ARCADE_URL}/escapes`, null);
  }

  /** The player left the game; the streak goes on */
  finish(): Observable<ArcadeResult> {
    return this.http.post<ArcadeResult>(`${ARCADE_URL}/finish`, null);
  }

  ranking(): Observable<Ranking> {
    return this.http.get<Ranking>(`${ARCADE_URL}/ranking`);
  }
}
