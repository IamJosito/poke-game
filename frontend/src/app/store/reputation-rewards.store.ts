import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withProps, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { LevelReward, RewardList } from '../models/reputation.model';
import { ReputationService } from '../services/reputation.service';
import { SessionStorageService } from '../services/session-storage.service';
import { CaptureStore } from './capture.store';
import { InventoryStore } from './inventory.store';
import { ReputationStore } from './reputation.store';
import { WalletStore } from './wallet.store';

type RewardsState = {
  list: RewardList | null;
  /** The list could not be loaded */
  loadFailed: boolean;
  /** The last claim failed for a reason the list does not explain */
  claimFailed: boolean;
  /** The level being claimed */
  claiming: number | null;
};

const initialState: RewardsState = {
  list: null,
  loadFailed: false,
  claimFailed: false,
  claiming: null,
};

export type ClaimOutcome =
  { status: 'claimed'; reward: LevelReward } | { status: 'boxesFull' | 'failed' };

/** The refusals that mean the list on screen is out of date */
const STALE = [403, 404, 409];

/**
 * The rewards of the levels of reputation. Provided by the dialog, so each opening asks again,
 * and apart from `ReputationStore` so it stays out of the initial bundle
 */
export const ReputationRewardsStore = signalStore(
  withState(initialState),
  withProps(() => ({
    _service: inject(ReputationService),
    _session: inject(SessionStorageService),
    _wallet: inject(WalletStore),
    _inventory: inject(InventoryStore),
    _captures: inject(CaptureStore),
    _reputation: inject(ReputationStore),
  })),
  withMethods((store) => {
    async function load(): Promise<void> {
      patchState(store, { loadFailed: false });
      try {
        const list = await firstValueFrom(store._service.rewards());
        patchState(store, { list });
        store._reputation.setPending(list.pending);
      } catch {
        patchState(store, { loadFailed: true });
      }
    }

    return {
      load,
      async claim(level: number): Promise<ClaimOutcome> {
        const session = store._session.token();
        patchState(store, { claiming: level, claimFailed: false });
        try {
          const { reward, pending, wallet } = await firstValueFrom(store._service.claim(level));
          patchState(store, ({ list }) => ({
            list: list && {
              ...list,
              pending,
              rewards: list.rewards.map((other) => (other.level === level ? reward : other)),
            },
          }));
          // What was given shows at once, unless the session changed meanwhile
          if (store._session.token() === session) {
            store._reputation.setPending(pending);
            store._wallet.receive({ wallet });
            if (reward.items.length) {
              void store._inventory.load();
            }
            if (reward.pokemon.length) {
              store._captures.reload();
            }
          }
          return { status: 'claimed', reward };
        } catch (error) {
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          if (status === 422) {
            patchState(store, ({ list }) => ({ list: list && { ...list, boxesFull: true } }));
            return { status: 'boxesFull' };
          }
          if (STALE.includes(status)) {
            await load();
          } else {
            patchState(store, { claimFailed: true });
          }
          return { status: 'failed' };
        } finally {
          patchState(store, { claiming: null });
        }
      },
    };
  }),
);
