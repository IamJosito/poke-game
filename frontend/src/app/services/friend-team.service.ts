import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { FriendTeam, FriendTeamList, TeamPokemon } from '../models/friend-team.model';
import { FRIENDS_URL } from './friend.service';

export const FRIEND_TEAMS_URL = `${FRIENDS_URL}/teams`;

/** The teams of the account for the even battles against friends */
@Injectable({ providedIn: 'root' })
export class FriendTeamService {
  private readonly http = inject(HttpClient);

  list(): Observable<FriendTeamList> {
    return this.http.get<FriendTeamList>(FRIEND_TEAMS_URL);
  }

  /** 400: something a species cannot have; 409: no room for another team */
  create(pokemon: readonly TeamPokemon[]): Observable<FriendTeam> {
    return this.http.post<FriendTeam>(FRIEND_TEAMS_URL, { pokemon });
  }

  /** 404: there is no such team any more */
  replace(teamId: number, pokemon: readonly TeamPokemon[]): Observable<FriendTeam> {
    return this.http.put<FriendTeam>(`${FRIEND_TEAMS_URL}/${teamId}`, { pokemon });
  }

  /** 404: there is no such team any more */
  remove(teamId: number): Observable<void> {
    return this.http.delete<void>(`${FRIEND_TEAMS_URL}/${teamId}`);
  }
}
