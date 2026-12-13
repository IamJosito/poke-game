import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CartLine,
  Checkout,
  GuestCheckout,
  GuestInventory,
  GuestRescue,
  Inventory,
  Rescue,
} from '../models/inventory.model';
import { GUEST_WALLET_URL } from './wallet.service';

export const INVENTORY_URL = '/api/inventory';
export const CHECKOUT_URL = '/api/shop/checkout';

/**
 * The Poké Balls and items of the trainer, and the shop. The server keeps them and checks every
 * throw and purchase; visitors send the wallet their browser keeps, which carries them.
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

  guestInventory(wallet: string | null): Observable<GuestInventory> {
    return this.http.post<GuestInventory>(`${GUEST_WALLET_URL}/inventory`, withToken({}, wallet));
  }

  guestThrow(ball: string, wallet: string | null): Observable<GuestInventory> {
    return this.http.post<GuestInventory>(
      `${GUEST_WALLET_URL}/throws`,
      withToken({ ball }, wallet),
    );
  }

  guestUseBerry(berry: string, wallet: string | null): Observable<GuestInventory> {
    return this.http.post<GuestInventory>(
      `${GUEST_WALLET_URL}/berries`,
      withToken({ berry }, wallet),
    );
  }

  guestDiscard(
    itemId: string,
    quantity: number,
    wallet: string | null,
  ): Observable<GuestInventory> {
    return this.http.post<GuestInventory>(
      `${GUEST_WALLET_URL}/discard`,
      withToken({ itemId, quantity }, wallet),
    );
  }

  guestRescue(wallet: string | null): Observable<GuestRescue> {
    return this.http.post<GuestRescue>(`${GUEST_WALLET_URL}/rescue`, withToken({}, wallet));
  }

  guestCheckout(
    items: CartLine[],
    total: number,
    wallet: string | null,
  ): Observable<GuestCheckout> {
    return this.http.post<GuestCheckout>(
      `${GUEST_WALLET_URL}/checkout`,
      withToken({ items, total }, wallet),
    );
  }
}

function withToken<T extends object>(body: T, wallet: string | null): T & { token?: string } {
  return wallet ? { ...body, token: wallet } : body;
}
