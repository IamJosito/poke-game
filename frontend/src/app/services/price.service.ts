import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ChangedPrices, ItemPrice, ItemPrices, PriceKind, PriceType } from '../models/price.model';
import { ADMIN_URL } from './admin.service';

export const PRICES_URL = '/api/prices';
export const ADMIN_PRICES_URL = `${ADMIN_URL}/prices`;

/** The prices of the game: anyone reads the changed ones, an ADMIN changes them */
@Injectable({ providedIn: 'root' })
export class PriceService {
  private readonly http = inject(HttpClient);

  changed(): Observable<ChangedPrices> {
    return this.http.get<ChangedPrices>(PRICES_URL);
  }

  /** Every price, with the password typed again */
  all(): Observable<ItemPrices> {
    return this.http.get<ItemPrices>(ADMIN_PRICES_URL);
  }

  change(kind: PriceKind, id: string, priceType: PriceType, price: number): Observable<ItemPrice> {
    return this.http.put<ItemPrice>(`${ADMIN_PRICES_URL}/${kind}/${id}`, { priceType, price });
  }
}
