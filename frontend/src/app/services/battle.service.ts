import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  AbandonedBattle,
  Battle,
  BattleAction,
  BattleMode,
  BattleRare,
  ChosenRare,
  TurnResponse,
} from '../models/battle.model';
import { GymDifficulty } from '../models/gym.model';
import { NamedApiResourceList } from '../models/pokeapi.model';
import { toPokemonList } from '../transformer/pokemon.transformer';
import { difficultyQuery } from './gym-difficulty';

export const BATTLES_URL = '/api/battles';
/** Every species, as a rival may be of any generation */
export const ALL_POKEMON_URL = 'https://pokeapi.co/api/v2/pokemon-species?limit=1025';

/** The server plays the battle and saves what it gives; the browser only says what is chosen */
@Injectable({ providedIn: 'root' })
export class BattleService {
  private readonly http = inject(HttpClient);

  /**
   * A new battle, in a zone if one is given. 409 `ZONE_CLOSED` when it is not open yet and 400
   * `NO_ZONE` when there is no such one: the battle there was goes on in both
   */
  start(mode: BattleMode, zone: string | null = null, species?: number): Observable<Battle> {
    return this.http.post<Battle>(
      BATTLES_URL,
      zone === null ? { mode } : { mode, zone, ...(species ? { species } : {}) },
    );
  }

  /**
   * A new battle against a gym leader with those copies, in their order. 400 `NO_LEADER` and 409
   * `MEDAL_CLOSED` for the leader; 400 `BAD_TEAM` and 409 `LEVEL_TOO_LOW`, `COPY_WORKING`,
   * `COPY_RESERVED` and `ITEM_REPEATED` for the team; in hard, 409 `HARD_CLOSED` until it is open
   */
  startGym(
    leader: string,
    team: readonly number[],
    difficulty: GymDifficulty = 'normal',
  ): Observable<Battle> {
    return this.http.post<Battle>(BATTLES_URL, {
      mode: 'gym',
      leader,
      team,
      ...difficultyQuery(difficulty),
    });
  }

  /**
   * The weekly challenge with those copies. 409 `CHALLENGE_LOCKED` without its upgrade and
   * `CHALLENGE_WON` once this week's is won; for the team, as against a leader
   */
  startWeekly(team: readonly number[]): Observable<Battle> {
    return this.http.post<Battle>(BATTLES_URL, { mode: 'weekly', team });
  }

  /**
   * The next battle of the league, with the team it was entered with, or the one there is halfway as it
   * is. 409 `NO_RUN` out of the league, and `COPY_GONE`, `COPY_WORKING`, `COPY_RESERVED` and
   * `ITEM_REPEATED` for the team
   */
  startLeague(difficulty: GymDifficulty = 'normal'): Observable<Battle> {
    return this.http.post<Battle>(BATTLES_URL, { mode: 'league', ...difficultyQuery(difficulty) });
  }

  /** The battle of the round of the tournament, or that one as it is if it is halfway. 409 `NO_TOURNAMENT` in none */
  startTournament(): Observable<Battle> {
    return this.http.post<Battle>(BATTLES_URL, { mode: 'tournament' });
  }

  turn(id: Battle['id'], version: number, action: BattleAction): Observable<TurnResponse> {
    return this.http.post<TurnResponse>(`${BATTLES_URL}/${id}/turn`, { version, action });
  }

  /** The unfinished battle of that mode, which in a gym and in the league are two, to go on after a reload */
  current(mode: BattleMode, difficulty: GymDifficulty = 'normal'): Observable<Battle> {
    return this.http.get<Battle>(`${BATTLES_URL}/current`, {
      params: { mode, ...difficultyQuery(difficulty) },
    });
  }

  /** Gives it up, and tells how the berries eaten in it were left; one of the league or of the tournament is lost */
  /** Turns «gentle hit» on or off, which the server keeps between battles */
  setGentleHit(enabled: boolean): Observable<unknown> {
    return this.http.put(`${BATTLES_URL}/gentle-hit`, { enabled });
  }

  abandon(id: Battle['id']): Observable<AbandonedBattle> {
    return this.http.delete<AbandonedBattle>(`${BATTLES_URL}/${id}`);
  }

  /** The rare item pending to choose, if any, and how far the next one is */
  rare(): Observable<BattleRare> {
    return this.http.get<BattleRare>(`${BATTLES_URL}/rare`);
  }

  /**
   * Chooses the pending rare item, or its money with `null` when there is none left to choose.
   * 400: not one of the options any more; 409: none is pending
   */
  chooseRare(itemId: string | null): Observable<ChosenRare> {
    return this.http.post<ChosenRare>(`${BATTLES_URL}/rare/choice`, { itemId });
  }

  /** The display name of each species by its number */
  names(): Observable<Map<number, string>> {
    return this.http
      .get<NamedApiResourceList>(ALL_POKEMON_URL)
      .pipe(
        map(
          (response) =>
            new Map(toPokemonList(response).map(({ id, displayName }) => [id, displayName])),
        ),
      );
  }
}
