import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ShinyPurchase, ShinyShop } from '../models/shiny-shop.model';

export const SHINY_SHOP_URL = '/api/shiny-shop';

/** The server has the upgrades and their prices, and charges the tokens */
@Injectable({ providedIn: 'root' })
export class ShinyShopService {
  private readonly http = inject(HttpClient);

  shop(): Observable<ShinyShop> {
    return this.http.get<ShinyShop>(SHINY_SHOP_URL);
  }

  /** 404 when there is no such upgrade; 409 `ALREADY_OWNED`, `NOT_AVAILABLE` or `NOT_ENOUGH_TOKENS` */
  buy(id: string): Observable<ShinyPurchase> {
    return this.http.post<ShinyPurchase>(`${SHINY_SHOP_URL}/${id}/buy`, {});
  }
}
