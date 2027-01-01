import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BattleZones, ZoneId } from '../models/battle-zone.model';
import { PokemonType } from '../models/pokemon-detail.model';

export const ZONES_URL = '/api/battles/zones';

/** The server has the zones and says which ones the reputation of the trainer opens */
@Injectable({ providedIn: 'root' })
export class BattleZoneService {
  private readonly http = inject(HttpClient);

  zones(): Observable<BattleZones> {
    return this.http.get<BattleZones>(ZONES_URL);
  }

  /** The trainer has seen every zone they have open, so none of them is new any more */
  see(): Observable<void> {
    return this.http.post<void>(`${ZONES_URL}/seen`, null);
  }

  /** Puts a lure of that type in the zone, in the place of the one there was */
  lure(zone: ZoneId, type: PokemonType): Observable<void> {
    return this.http.put<void>(`${ZONES_URL}/${zone}/lure`, { type });
  }

  /** The species of the Pokédex the whistle can call in the zone */
  whistle(zone: ZoneId): Observable<{ species: number[] }> {
    return this.http.get<{ species: number[] }>(`${ZONES_URL}/${zone}/whistle`);
  }
}
