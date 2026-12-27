import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ChosenStarter, StarterChoice } from '../models/starter.model';

export const STARTER_URL = '/api/starter';

/** The server gives each account one starter, and decides how it is */
@Injectable({ providedIn: 'root' })
export class StarterService {
  private readonly http = inject(HttpClient);

  choice(): Observable<StarterChoice> {
    return this.http.get<StarterChoice>(STARTER_URL);
  }

  /** 409 `STARTER_CHOSEN` when the account already has one */
  choose(pokemonId: number): Observable<ChosenStarter> {
    return this.http.post<ChosenStarter>(STARTER_URL, { pokemonId });
  }
}
