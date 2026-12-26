import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BattleZones } from '../models/battle-zone.model';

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
}
