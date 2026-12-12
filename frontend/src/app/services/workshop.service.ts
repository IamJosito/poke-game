import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Crafted, GridSlot, Workshop } from '../models/workshop.model';

export const WORKSHOP_URL = '/api/workshop';

/** The crafting table, for users only. The server decides what is made and spent */
@Injectable({ providedIn: 'root' })
export class WorkshopService {
  private readonly http = inject(HttpClient);

  workshop(): Observable<Workshop> {
    return this.http.get<Workshop>(WORKSHOP_URL);
  }

  /** The nine slots of the table by rows, `null` when empty */
  craft(grid: readonly (GridSlot | null)[]): Observable<Crafted> {
    return this.http.post<Crafted>(`${WORKSHOP_URL}/craft`, { grid });
  }

  /** Spends the recipe item of a ball */
  unlock(ball: string): Observable<{ unlockedRecipes: string[] }> {
    return this.http.post<{ unlockedRecipes: string[] }>(
      `${WORKSHOP_URL}/recipes/${ball}/unlock`,
      {},
    );
  }
}
