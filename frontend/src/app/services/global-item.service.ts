import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { GlobalItemId, GlobalItems } from '../models/global-item.model';

export const GLOBAL_ITEMS_URL = '/api/global-items';

/** The global items of the account, and whether each one is enabled */
@Injectable({ providedIn: 'root' })
export class GlobalItemService {
  private readonly http = inject(HttpClient);

  items(): Observable<GlobalItems> {
    return this.http.get<GlobalItems>(GLOBAL_ITEMS_URL);
  }

  enable(id: GlobalItemId, enabled: boolean): Observable<GlobalItems> {
    return this.http.put<GlobalItems>(`${GLOBAL_ITEMS_URL}/${id}`, { enabled });
  }
}
