import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Wallet } from '../models/wallet.model';

export const WALLET_URL = '/api/wallet';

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
}
