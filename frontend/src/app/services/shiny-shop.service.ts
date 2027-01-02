import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ShinyPurchase, ShinyShop, ShinyTokens } from '../models/shiny-shop.model';

export const SHINY_SHOP_URL = '/api/shiny-shop';
export const SHINY_TOKENS_URL = '/api/shiny-tokens';

/** The server has the upgrades and their prices, and charges the tokens */
@Injectable({ providedIn: 'root' })
export class ShinyShopService {
  private readonly http = inject(HttpClient);

  shop(): Observable<ShinyShop> {
    return this.http.get<ShinyShop>(SHINY_SHOP_URL);
  }

  /** The weekly missions; asking for them also pays the tokens the account had earned */
  tokens(): Observable<ShinyTokens> {
    return this.http.get<ShinyTokens>(SHINY_TOKENS_URL);
  }

  /** 404 when there is no such upgrade; 409 `ALREADY_OWNED`, `NOT_AVAILABLE` or `NOT_ENOUGH_TOKENS` */
  buy(id: string): Observable<ShinyPurchase> {
    return this.http.post<ShinyPurchase>(`${SHINY_SHOP_URL}/${id}/buy`, {});
  }
}
