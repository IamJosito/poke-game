import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { EffectOffer, ThrowChoice } from '../models/effect.model';

export const EFFECTS_URL = '/api/shop/effects';
export const THROWS_URL = '/api/workshop/throws';

/** The throw effects of an account: which it owns and which each type of Poké Ball is thrown with */
@Injectable({ providedIn: 'root' })
export class EffectService {
  private readonly http = inject(HttpClient);

  effects(): Observable<EffectOffer[]> {
    return this.http.get<EffectOffer[]>(EFFECTS_URL);
  }

  throws(): Observable<ThrowChoice[]> {
    return this.http.get<ThrowChoice[]>(THROWS_URL);
  }

  /** Throws that type of ball with an effect the account owns */
  setThrow(ballType: string, effectId: string): Observable<ThrowChoice> {
    return this.http.put<ThrowChoice>(THROWS_URL, { ballType, effectId });
  }
}
