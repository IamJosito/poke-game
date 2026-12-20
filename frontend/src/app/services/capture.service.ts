import { isPlatformBrowser } from '@angular/common';
import { HttpClient, httpResource, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { Observable } from 'rxjs';
import {
  Capture,
  CaptureList,
  CaptureResult,
  CopyList,
  Encounter,
  ImportResult,
} from '../models/capture.model';

export const CAPTURES_URL = '/api/captures';
export const COPIES_URL = `${CAPTURES_URL}/copies`;
export const ENCOUNTERS_URL = '/api/encounters';

export const EMPTY_COPIES: CopyList = { copies: [], boxSize: 30, boxes: 40 };

@Injectable({ providedIn: 'root' })
export class CaptureService {
  private readonly http = inject(HttpClient);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /**
   * Must be called from an injection context. Captures belong to the logged in user, so
   * they are only requested in the browser with a session, and again for every new one.
   */
  capturedResource(token: () => string | null): HttpResourceRef<Capture[]> {
    return httpResource(
      () => {
        const sessionToken = token();
        return this.isBrowser && sessionToken
          ? { url: CAPTURES_URL, headers: { Authorization: `Bearer ${sessionToken}` } }
          : undefined;
      },
      {
        defaultValue: [],
        parse: (response) => (response as CaptureList).captures,
      },
    );
  }

  /**
   * Must be called from an injection context. Every copy with its slot in the Boxes, requested
   * only while [enabled] is true because only the Box screen needs them.
   */
  copiesResource(token: () => string | null, enabled: () => boolean): HttpResourceRef<CopyList> {
    return httpResource(
      () => {
        const sessionToken = token();
        return this.isBrowser && sessionToken && enabled()
          ? { url: COPIES_URL, headers: { Authorization: `Bearer ${sessionToken}` } }
          : undefined;
      },
      {
        defaultValue: EMPTY_COPIES,
        parse: (response) => response as CopyList,
      },
    );
  }

  /**
   * Adds what the trainer caught without an account to the one that just logged in, by the seal the
   * server gave each copy. The token goes along because the session is not stored yet.
   */
  importCopies(
    token: string,
    copies: {
      seal: string;
      protected: boolean;
      nickname?: string | null;
      teamSlot?: number | null;
    }[],
  ): Observable<ImportResult> {
    return this.http.post<ImportResult>(
      `${CAPTURES_URL}/import`,
      { copies },
      { headers: { Authorization: `Bearer ${token}` } },
    );
  }

  /** The server makes the wild Pokémon; [wallet] is the signed one of a visitor */
  encounter(wallet: string | null): Observable<Encounter> {
    return this.http.post<Encounter>(ENCOUNTERS_URL, wallet ? { token: wallet } : {});
  }

  /** Catches that encounter, which the server pays for */
  capture(encounterId: string, wallet: string | null, ball?: string): Observable<CaptureResult> {
    return this.http.put<CaptureResult>(`${CAPTURES_URL}/encounter/${encounterId}`, {
      ...(wallet ? { token: wallet } : {}),
      ...(ball ? { ball } : {}),
    });
  }

  /** Releases that copy only; the answer has the copies of its species left */
  releaseCopy(copyId: number): Observable<Capture> {
    return this.http.delete<Capture>(`${COPIES_URL}/${copyId}`);
  }

  /** Sorts the copies of that box, or of every box when it is null; the answer has every copy */
  sortCopies(box: number | null): Observable<CopyList> {
    return this.http.post<CopyList>(`${COPIES_URL}/sort`, box === null ? {} : { box });
  }

  /** Protects that copy from being released, or takes the protection off; the answer has every copy */
  protectCopy(copyId: number, isProtected: boolean): Observable<CopyList> {
    return this.http.put<CopyList>(`${COPIES_URL}/${copyId}/protected`, { protected: isProtected });
  }

  /** Releases all those copies or, when one of them is protected, none; the answer has every copy left */
  releaseCopies(copyIds: number[]): Observable<CopyList> {
    return this.http.post<CopyList>(`${COPIES_URL}/release`, { copyIds });
  }

  /**
   * Moves those copies to the free slots of a box from that slot on, keeping their order; the answer
   * has every copy. Nothing moves when they do not fit.
   */
  moveCopies(copyIds: number[], box: number, slot: number): Observable<CopyList> {
    return this.http.post<CopyList>(`${COPIES_URL}/move`, { copyIds, box, slot });
  }

  /** Moves that copy to a slot, swapping with the one there; the answer has every copy, as the list does */
  moveCopy(copyId: number, box: number, slot: number): Observable<CopyList> {
    return this.http.put<CopyList>(`${COPIES_URL}/${copyId}/position`, { box, slot });
  }
}
