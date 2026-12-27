import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CartLine, Checkout, Inventory, Rescue } from '../models/inventory.model';

export const INVENTORY_URL = '/api/inventory';
export const CHECKOUT_URL = '/api/shop/checkout';

/**
 * The Poké Balls and items of an account, and the shop. The server keeps them and checks every
 * throw and purchase.
 */
@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly http = inject(HttpClient);

  inventory(): Observable<Inventory> {
    return this.http.get<Inventory>(INVENTORY_URL);
  }

  /** Spends one [ball] on a throw */
  throwBall(ball: string): Observable<Inventory> {
    return this.http.post<Inventory>(`${INVENTORY_URL}/throws`, { ball });
  }

  /** Spends one [berry] and makes it the one working, in place of the one before */
  useBerry(berry: string): Observable<Inventory> {
    return this.http.post<Inventory>(`${INVENTORY_URL}/berries`, { berry });
  }

  /** Throws away [quantity] units of a ball or an item, which cannot be taken back */
  discard(itemId: string, quantity: number): Observable<Inventory> {
    return this.http.post<Inventory>(`${INVENTORY_URL}/discard`, { itemId, quantity });
  }

  /** Asks for a ball when there is none left */
  rescue(): Observable<Rescue> {
    return this.http.post<Rescue>(`${INVENTORY_URL}/rescue`, {});
  }

  /** `total` is what the cart was shown to cost: with other prices nothing is bought */
  checkout(items: CartLine[], total: number): Observable<Checkout> {
    return this.http.post<Checkout>(CHECKOUT_URL, { items, total });
  }
}
