import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { TrainingRequest, TrainingResult } from '../models/training.model';
import { COPIES_URL } from './capture.service';

/** The training zone: the points, moves, nature and ability of one copy, paid in pokédollars */
@Injectable({ providedIn: 'root' })
export class TrainingService {
  private readonly http = inject(HttpClient);

  train(copyId: number, request: TrainingRequest): Observable<TrainingResult> {
    return this.http.post<TrainingResult>(`${COPIES_URL}/${copyId}/training`, request);
  }
}
