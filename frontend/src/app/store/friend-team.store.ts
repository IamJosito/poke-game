import { HttpErrorResponse } from '@angular/common/http';
import { effect, inject, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { FriendTeam, TeamPokemon } from '../models/friend-team.model';
import { FriendTeamService } from '../services/friend-team.service';
import { SessionStorageService } from '../services/session-storage.service';

/** How many teams anyone can save, until the server says it */
export const FRIEND_TEAM_LIMIT = 8;

type FriendTeamState = {
  /** The oldest first */
  teams: FriendTeam[];
  limit: number;
  status: 'loading' | 'loaded' | 'failed';
};

const initialState: FriendTeamState = { teams: [], limit: FRIEND_TEAM_LIMIT, status: 'loading' };

export type SaveTeamOutcome =
  { kind: 'saved'; team: FriendTeam } | { kind: 'error'; key: TranslationKey };

const isMissing = (error: unknown) => error instanceof HttpErrorResponse && error.status === 404;

/** The teams saved for the even battles against friends */
export const FriendTeamStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(FriendTeamService),
    _session: inject(SessionStorageService),
  })),
  withMethods((store) => ({
    async load(): Promise<void> {
      const token = store._session.token();
      if (!token) {
        return;
      }
      if (store.status() === 'failed') {
        patchState(store, { status: 'loading' });
      }
      try {
        const { teams, limit } = await firstValueFrom(store._service.list());
        if (store._session.token() === token) {
          patchState(store, { teams, limit, status: 'loaded' });
        }
      } catch {
        // What was known stays on screen
        if (store._session.token() === token && store.status() !== 'loaded') {
          patchState(store, { status: 'failed' });
        }
      }
    },
    /** Saves a new team, or the changes of the one with [teamId] */
    async save(teamId: number | null, pokemon: readonly TeamPokemon[]): Promise<SaveTeamOutcome> {
      try {
        const team = await firstValueFrom(
          teamId === null
            ? store._service.create(pokemon)
            : store._service.replace(teamId, pokemon),
        );
        patchState(store, ({ teams }) => ({
          teams:
            teamId === null
              ? [...teams, team]
              : teams.map((saved) => (saved.id === teamId ? team : saved)),
        }));
        return { kind: 'saved', team };
      } catch (error) {
        const full = error instanceof HttpErrorResponse && error.error?.code === 'TEAM_LIMIT';
        return {
          kind: 'error',
          key: full ? 'teams.full' : isMissing(error) ? 'teams.gone' : 'teams.saveFailed',
        };
      }
    },
    /** False when the server could not be told. One that was not there any more is gone too */
    async remove(teamId: number): Promise<boolean> {
      try {
        await firstValueFrom(store._service.remove(teamId));
      } catch (error) {
        if (!isMissing(error)) {
          return false;
        }
      }
      patchState(store, ({ teams }) => ({ teams: teams.filter(({ id }) => id !== teamId) }));
      return true;
    },
  })),
  withHooks({
    onInit(store) {
      // Each session has its own teams
      let session = store._session.token();
      effect(() => {
        const token = store._session.token();
        if (token !== session) {
          session = token;
          untracked(() => patchState(store, initialState));
        }
      });
    },
  }),
);
