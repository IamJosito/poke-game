import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { User } from '../models/auth.model';
import { TrainerChanges } from '../models/trainer.model';

export const TRAINER_URL = '/api/trainer';

@Injectable({ providedIn: 'root' })
export class TrainerService {
  private readonly http = inject(HttpClient);

  update(changes: TrainerChanges): Observable<User> {
    return this.http.patch<User>(TRAINER_URL, changes);
  }
}
