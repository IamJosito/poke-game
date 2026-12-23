import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { RareClaim, Reputation, RewardClaim, RewardList } from '../models/reputation.model';

export const REPUTATION_URL = '/api/reputation';
export const REWARDS_URL = `${REPUTATION_URL}/rewards`;

/** The server keeps the reputation and works out every point: the browser only asks for it */
@Injectable({ providedIn: 'root' })
export class ReputationService {
  private readonly http = inject(HttpClient);

  reputation(): Observable<Reputation> {
    return this.http.get<Reputation>(REPUTATION_URL);
  }

  /** The reward of every level and its state */
  rewards(): Observable<RewardList> {
    return this.http.get<RewardList>(REWARDS_URL);
  }

  /** 403: level not reached; 409: already claimed; 422: the Boxes are full */
  claim(level: number): Observable<RewardClaim> {
    return this.http.post<RewardClaim>(`${REWARDS_URL}/${level}/claim`, null);
  }

  /**
   * Chooses the rare item of a level, or its money with `null` when there is none left to choose.
   * 400: not one of the options any more; 403: level not reached; 409: already chosen
   */
  choose(level: number, itemId: string | null): Observable<RareClaim> {
    return this.http.post<RareClaim>(`${REWARDS_URL}/${level}/choice`, { itemId });
  }

  /** The streak of the story mode is lost: a Pokémon fled or the trainer left the game */
  resetStreak(): Observable<void> {
    return this.http.post<void>(`${REPUTATION_URL}/streak/reset`, null);
  }
}
