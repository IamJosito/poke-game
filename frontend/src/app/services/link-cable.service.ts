import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { LinkEvolutionOptions, LinkEvolved } from '../models/link-evolution.model';
import { COPIES_URL } from './capture.service';

/**
 * The Link Cable of the shiny token shop. Evolving answers 403 without it and 409 `CANNOT_EVOLVE` or
 * `BUSY`, and then nothing changes.
 */
@Injectable({ providedIn: 'root' })
export class LinkCableService {
  private readonly http = inject(HttpClient);

  options(copyId: number): Observable<LinkEvolutionOptions> {
    return this.http.get<LinkEvolutionOptions>(`${COPIES_URL}/${copyId}/link-evolution`);
  }

  evolve(copyId: number): Observable<LinkEvolved> {
    return this.http.post<LinkEvolved>(`${COPIES_URL}/${copyId}/link-evolution`, {});
  }
}
