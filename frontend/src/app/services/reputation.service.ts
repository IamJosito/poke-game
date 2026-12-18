import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Reputation } from '../models/reputation.model';

export const REPUTATION_URL = '/api/reputation';

/** The server keeps the reputation and works out every point: the browser only asks for it */
@Injectable({ providedIn: 'root' })
export class ReputationService {
  private readonly http = inject(HttpClient);

  reputation(): Observable<Reputation> {
    return this.http.get<Reputation>(REPUTATION_URL);
  }

  /** The streak of the story mode is lost: a Pokémon fled or the trainer left the game */
  resetStreak(): Observable<void> {
    return this.http.post<void>(`${REPUTATION_URL}/streak/reset`, null);
  }
}
