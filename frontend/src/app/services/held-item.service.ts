import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PokemonCopy } from '../models/capture.model';
import { OwnedHeldItems } from '../models/held-item.model';
import { COPIES_URL } from './capture.service';

export const HELD_ITEMS_URL = '/api/held-items';

/** The items to hold of the account, and which Pokémon holds each one */
@Injectable({ providedIn: 'root' })
export class HeldItemService {
  private readonly http = inject(HttpClient);

  owned(): Observable<OwnedHeldItems> {
    return this.http.get<OwnedHeldItems>(HELD_ITEMS_URL);
  }

  /** Null takes off what the copy holds; the answer is the copy */
  hold(copyId: number, itemId: string | null): Observable<PokemonCopy> {
    return this.http.put<PokemonCopy>(`${COPIES_URL}/${copyId}/held-item`, { itemId });
  }
}
