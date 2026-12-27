import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Gyms } from '../models/gym.model';

export const GYMS_URL = '/api/gyms';

/** The server has the leaders and says which ones are beaten; they are fought in `BattleService` */
@Injectable({ providedIn: 'root' })
export class GymService {
  private readonly http = inject(HttpClient);

  gyms(): Observable<Gyms> {
    return this.http.get<Gyms>(GYMS_URL);
  }
}
