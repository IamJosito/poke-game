import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Collection, Farm } from '../models/farm.model';

export const FARM_URL = '/api/idle/farm';

/** The apricorn farm, for users only. The server decides how the trees grow and what they give */
@Injectable({ providedIn: 'root' })
export class FarmService {
  private readonly http = inject(HttpClient);

  farm(): Observable<Farm> {
    return this.http.get<Farm>(FARM_URL);
  }

  addWorkers(copyIds: readonly number[]): Observable<Farm> {
    return this.http.post<Farm>(`${FARM_URL}/workers`, { copyIds });
  }

  removeWorker(copyId: number): Observable<Farm> {
    return this.http.delete<Farm>(`${FARM_URL}/workers/${copyId}`);
  }

  collect(slot: number): Observable<Collection> {
    return this.http.post<Collection>(`${FARM_URL}/trees/${slot}/collect`, {});
  }

  /** Every tree that is ready, which may be none */
  collectAll(): Observable<Collection> {
    return this.http.post<Collection>(`${FARM_URL}/collect`, {});
  }
}
