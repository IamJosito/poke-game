import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { Battle, BattleAction, BattleMode, TurnResponse } from '../models/battle.model';
import { BattleService } from '../services/battle.service';
import { AuthStore } from './auth.store';
import { CaptureStore } from './capture.store';
import { ReputationStore } from './reputation.store';
import { WalletStore } from './wallet.store';

/** `noTeam`: nobody to fight with; `gone`: this battle is over for the server; `failed`: retry */
export type BattleError = 'noTeam' | 'gone' | 'failed';

type BattleState = {
  /** The battle as the server last said it, which the screen reaches by playing the events */
  battle: Battle | null;
  error: BattleError | null;
  pending: boolean;
};

const initialState: BattleState = { battle: null, error: null, pending: false };

function errorOf(failure: unknown): BattleError {
  if (!(failure instanceof HttpErrorResponse)) {
    return 'failed';
  }
  const code = (failure.error as { code?: string } | null)?.code;
  if (code === 'NO_TEAM') {
    return 'noTeam';
  }
  return failure.status === 404 || failure.status === 409 ? 'gone' : 'failed';
}

export const BattleStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(BattleService),
    _wallet: inject(WalletStore),
    _reputation: inject(ReputationStore),
    _captures: inject(CaptureStore),
    _auth: inject(AuthStore),
  })),
  withComputed(({ battle, _captures, _auth }) => ({
    /** Story battles won in a row, as of the last battle seen; null before any */
    streak: computed(() => (battle()?.mode === 'story' ? battle()!.streak : null)),
    /** Arcade battles won in a row in the series, as of the last battle seen */
    runWins: computed(() => (battle()?.mode === 'arcade' ? battle()!.runWins : 0)),
    /** The entries to a battle need a Pokémon in the team (the copies must be loaded) */
    hasTeam: computed(() => _captures.copies().some((copy) => copy.teamSlot !== null)),
    /** Battles need an account */
    loggedIn: computed(() => _auth.isLoggedIn()),
  })),
  withMethods((store) => {
    async function ask<T>(request: () => Promise<T>): Promise<T | null> {
      patchState(store, { pending: true, error: null });
      try {
        const answer = await request();
        patchState(store, { pending: false });
        return answer;
      } catch (failure) {
        patchState(store, { pending: false, error: errorOf(failure) });
        return null;
      }
    }

    return {
      /** A new battle, which throws away the one before */
      async start(mode: BattleMode): Promise<Battle | null> {
        patchState(store, { battle: null });
        const battle = await ask(() => firstValueFrom(store._service.start(mode)));
        patchState(store, { battle });
        return battle;
      },
      /** Loads the copies, to know whether there is a team to battle with */
      loadTeam(): void {
        store._captures.loadCopies();
      },
      /** The battle goes on after a turn that could not be sent */
      clearError(): void {
        patchState(store, { error: null });
      },
      async turn(action: BattleAction): Promise<TurnResponse | null> {
        const battle = store.battle();
        if (!battle || store.pending()) {
          return null;
        }
        const answer = await ask(() =>
          firstValueFrom(store._service.turn(battle.id, battle.version, action)),
        );
        if (answer) {
          patchState(store, { battle: answer.battle });
        }
        return answer;
      },
      /**
       * Shows what the battle saved: called once the screen has celebrated it, so the header does
       * not give it away before
       */
      settle({ wallet, reputation }: TurnResponse): void {
        store._wallet.receive({ wallet });
        store._reputation.receive(reputation);
        store._captures.reloadCopies();
      },
    };
  }),
);
