import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CopyList, PokemonCopy } from '../models/capture.model';
import { CAPTURES_URL, COPIES_URL } from './capture.service';
import { TeamDrop } from './guest-team';

/** The team and the nicknames, which only the Box changes, so they stay out of the first screen */
@Injectable({ providedIn: 'root' })
export class TeamService {
  private readonly http = inject(HttpClient);

  /**
   * The whole team in its order; those that leave it go to [to] if it is given. The answer has
   * every copy, since the slots of the Boxes change too.
   */
  setTeam(copyIds: number[], to?: TeamDrop): Observable<CopyList> {
    return this.http.put<CopyList>(`${CAPTURES_URL}/team`, to ? { copyIds, to } : { copyIds });
  }

  /** Null takes the nickname off; the answer is the copy */
  setNickname(copyId: number, nickname: string | null): Observable<PokemonCopy> {
    return this.http.put<PokemonCopy>(`${COPIES_URL}/${copyId}/nickname`, { nickname });
  }
}
