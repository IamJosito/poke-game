import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Daycare, Hatch } from '../models/daycare.model';

export const DAYCARE_URL = '/api/daycare';

/** The daycare, for users only. The server decides the egg, what it inherits and how it grows */
@Injectable({ providedIn: 'root' })
export class DaycareService {
  private readonly http = inject(HttpClient);

  daycare(): Observable<Daycare> {
    return this.http.get<Daycare>(DAYCARE_URL);
  }

  leave(copyIds: readonly number[]): Observable<Daycare> {
    return this.http.post<Daycare>(`${DAYCARE_URL}/pairs`, { copyIds });
  }

  /** Loses the egg, if there is one: the screen asks first */
  takeBack(pairId: number): Observable<Daycare> {
    return this.http.delete<Daycare>(`${DAYCARE_URL}/pairs/${pairId}`);
  }

  hatch(pairId: number): Observable<Hatch> {
    return this.http.post<Hatch>(`${DAYCARE_URL}/pairs/${pairId}/hatch`, {});
  }

  /** The one of the week, which the server draws */
  takeMysteryEgg(): Observable<Daycare> {
    return this.http.post<Daycare>(`${DAYCARE_URL}/mystery-egg`, {});
  }

  hatchMysteryEgg(): Observable<Hatch> {
    return this.http.post<Hatch>(`${DAYCARE_URL}/mystery-egg/hatch`, {});
  }
}
