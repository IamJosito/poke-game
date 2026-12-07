import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { GuestReward, Reward, Wallet } from '../models/wallet.model';

export const WALLET_URL = '/api/wallet';
export const GUEST_WALLET_URL = '/api/guest-wallet';

/**
 * The server keeps the money and works out every reward: the browser only says what happened, and
 * never how much was earned.
 */
@Injectable({ providedIn: 'root' })
export class WalletService {
  private readonly http = inject(HttpClient);

  balance(): Observable<Wallet> {
    return this.http.get<Wallet>(WALLET_URL);
  }

  /** Adds a visitor's wallet to the account of [token], which is not saved yet when this is sent */
  importGuest(token: string, wallet: string): Observable<Reward> {
    return this.http.post<Reward>(
      `${WALLET_URL}/import`,
      { token: wallet },
      { headers: { Authorization: `Bearer ${token}` } },
    );
  }

  /** A visitor caught a Pokémon in the story mode */
  guestCapture(pokemonId: number, shiny: boolean, wallet: string | null): Observable<GuestReward> {
    return this.http.post<GuestReward>(`${GUEST_WALLET_URL}/captures`, {
      pokemonId,
      shiny,
      ...(wallet ? { token: wallet } : {}),
    });
  }

  /** A visitor caught a Pokémon in the arcade, the `captures`-th of the game */
  guestArcade(captures: number, wallet: string | null): Observable<GuestReward> {
    return this.http.post<GuestReward>(`${GUEST_WALLET_URL}/arcade`, {
      captures,
      ...(wallet ? { token: wallet } : {}),
    });
  }
}
