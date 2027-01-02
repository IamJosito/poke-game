import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Candies, UsedCandy } from '../models/candy.model';

export const CANDIES_URL = '/api/candies';

/** The server says how many candies there are and does the levelling up */
@Injectable({ providedIn: 'root' })
export class CandyService {
  private readonly http = inject(HttpClient);

  candies(): Observable<Candies> {
    return this.http.get<Candies>(CANDIES_URL);
  }

  /** One level each; 409 with the reason in `code` when the Pokémon cannot take them */
  use(copyId: number, quantity: number): Observable<UsedCandy> {
    return this.http.post<UsedCandy>(`${CANDIES_URL}/use`, { copyId, quantity });
  }
}
