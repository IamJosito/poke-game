import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import type { Minigame } from '../Minigames/wild-encounter';
import { ArcadeCapture, ArcadeEnd, ArcadeStart, Ranking } from '../models/arcade.model';

export const ARCADE_URL = '/api/arcade';

/** The server counts the arcade: the browser only tells it what happened */
@Injectable({ providedIn: 'root' })
export class ArcadeService {
  private readonly http = inject(HttpClient);

  /** Starts a game of a minigame, with its streak from zero */
  startGame(game: Minigame): Observable<ArcadeStart> {
    return this.http.post<ArcadeStart>(`${ARCADE_URL}/games`, { game });
  }

  /**
   * Counts a capture of the Pokémon `pokemonId`, which the server pays at once. `ball` is the type
   * of Poké Ball thrown, whose effect adds a bonus.
   */
  registerCapture(pokemonId: number, ball?: string): Observable<ArcadeCapture> {
    return this.http.post<ArcadeCapture>(
      `${ARCADE_URL}/captures`,
      ball ? { pokemonId, ball } : { pokemonId },
    );
  }

  /** Ends the streak and the game */
  registerEscape(): Observable<ArcadeEnd> {
    return this.http.post<ArcadeEnd>(`${ARCADE_URL}/escapes`, null);
  }

  /** The player left the game; the streak goes on */
  finish(): Observable<ArcadeEnd> {
    return this.http.post<ArcadeEnd>(`${ARCADE_URL}/finish`, null);
  }

  ranking(game: Minigame): Observable<Ranking> {
    return this.http.get<Ranking>(`${ARCADE_URL}/ranking`, { params: { game } });
  }
}
