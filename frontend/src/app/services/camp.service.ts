import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Camp } from '../models/camp.model';

export const CAMP_URL = '/api/camp';

/** The server says who is in the Camp and who may go in */
@Injectable({ providedIn: 'root' })
export class CampService {
  private readonly http = inject(HttpClient);

  camp(): Observable<Camp> {
    return this.http.get<Camp>(CAMP_URL);
  }

  put(place: number, copyId: number): Observable<Camp> {
    return this.http.put<Camp>(`${CAMP_URL}/${place}`, { copyId });
  }

  remove(place: number): Observable<Camp> {
    return this.http.delete<Camp>(`${CAMP_URL}/${place}`);
  }
}
