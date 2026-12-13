import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BoardLayout, ExpeditionAnswer, Mine, PickaxeId } from '../models/mine.model';

export const MINE_URL = '/api/idle/mine';

/** The mine and its pickaxes, for users only. The server buries the minerals and pays them */
@Injectable({ providedIn: 'root' })
export class MineService {
  private readonly http = inject(HttpClient);

  mine(): Observable<Mine> {
    return this.http.get<Mine>(MINE_URL);
  }

  start(layout: BoardLayout): Observable<Mine> {
    return this.http.post<Mine>(`${MINE_URL}/expedition`, { layout });
  }

  hit(cell: number): Observable<ExpeditionAnswer> {
    return this.http.post<ExpeditionAnswer>(`${MINE_URL}/expedition/hits`, { cell });
  }

  leave(): Observable<ExpeditionAnswer> {
    return this.http.delete<ExpeditionAnswer>(`${MINE_URL}/expedition`);
  }

  /** `expectedPrice` is the one shown: with another one nothing is bought */
  buy(pickaxe: PickaxeId, expectedPrice: number): Observable<Mine> {
    return this.http.post<Mine>(
      `${MINE_URL}/pickaxes/${pickaxe}/buy`,
      {},
      { params: { expectedPrice } },
    );
  }

  equip(pickaxe: PickaxeId): Observable<Mine> {
    return this.http.put<Mine>(`${MINE_URL}/pickaxe`, { pickaxe });
  }
}
