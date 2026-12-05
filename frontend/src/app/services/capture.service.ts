import { isPlatformBrowser } from '@angular/common';
import { HttpClient, httpResource, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { Observable } from 'rxjs';
import { CaptureList } from '../models/capture.model';

export const CAPTURES_URL = '/api/captures';

@Injectable({ providedIn: 'root' })
export class CaptureService {
  private readonly http = inject(HttpClient);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /**
   * Must be called from an injection context. Captures belong to the logged in user, so
   * they are only requested in the browser with a session, and again for every new one.
   */
  capturedIdsResource(token: () => string | null): HttpResourceRef<number[]> {
    return httpResource(
      () => {
        const sessionToken = token();
        return this.isBrowser && sessionToken
          ? { url: CAPTURES_URL, headers: { Authorization: `Bearer ${sessionToken}` } }
          : undefined;
      },
      {
        defaultValue: [],
        parse: (response) => (response as CaptureList).pokemonIds,
      },
    );
  }

  save(pokemonId: number): Observable<unknown> {
    return this.http.put(`${CAPTURES_URL}/${pokemonId}`, null);
  }

  release(pokemonId: number): Observable<unknown> {
    return this.http.delete(`${CAPTURES_URL}/${pokemonId}`);
  }
}
