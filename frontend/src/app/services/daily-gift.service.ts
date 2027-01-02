import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ClaimedGift, DailyGiftStatus } from '../models/daily-gift.model';

export const DAILY_GIFT_URL = '/api/daily-gift';

/** The server decides which day it is and what each gift is */
@Injectable({ providedIn: 'root' })
export class DailyGiftService {
  private readonly http = inject(HttpClient);

  status(): Observable<DailyGiftStatus> {
    return this.http.get<DailyGiftStatus>(DAILY_GIFT_URL);
  }

  /** 409 `GIFT_CLAIMED` when today's was already opened */
  claim(): Observable<ClaimedGift> {
    return this.http.post<ClaimedGift>(`${DAILY_GIFT_URL}/claim`, {});
  }
}
