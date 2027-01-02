import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, PLATFORM_ID, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { DEFAULT_BALL } from '../Minigames/CircleCatch/balls/ball-catalog';
import { BallDefinition } from '../Minigames/CircleCatch/balls/ball.model';
import { EffectOffer, ThrowChoice } from '../models/effect.model';
import { EffectService } from '../services/effect.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import {
  DEFAULT_EFFECT_ID,
  effectOf,
  SPARKLE_EFFECT,
  SPARKLE_UPGRADE,
} from '../Shop/effect-catalog';
import { ShinyShopStore } from './shiny-shop.store';

type EffectState = {
  /** What the server says about each effect; `null` until it answers */
  offers: EffectOffer[] | null;
  /** The effect each type of ball is thrown with, where it is not the default */
  throws: ThrowChoice[];
  /** Only asked for once something needs it */
  requested: boolean;
};

/** `notYours`: the effect is not bought or the recipe is locked. `unknown`: it does not exist */
export type ThrowOutcome = 'set' | 'notYours' | 'unknown' | 'failed';

/**
 * The throw effects of the account: which it owns and what each type of ball is thrown with.
 * Visitors have none, so they throw every ball with the default effect.
 */
export const EffectStore = signalStore(
  { providedIn: 'root' },
  withState<EffectState>({ offers: null, throws: [], requested: false }),
  withProps(() => ({
    _service: inject(EffectService),
    _session: inject(SessionStorageService),
    _queue: inject(RequestQueue),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    _shinyShop: inject(ShinyShopStore),
  })),
  withComputed(({ offers, throws, _shinyShop }) => ({
    loaded: computed(() => offers() !== null),
    /** Ids of the effects the account can throw with: the default one is everybody's */
    owned: computed(
      (): ReadonlySet<string> =>
        new Set([
          DEFAULT_EFFECT_ID,
          ...(offers() ?? []).filter((o) => o.owned).map((o) => o.id),
          // The one of the shiny token shop, which the Shop does not tell of
          ...(_shinyShop.owned().has(SPARKLE_UPGRADE) ? [SPARKLE_EFFECT.id] : []),
        ]),
    ),
    chosen: computed(
      (): ReadonlyMap<string, string> => new Map(throws().map((t) => [t.ballType, t.effectId])),
    ),
  })),
  withMethods((store) => {
    async function load(): Promise<void> {
      const session = store._session.token();
      if (!store._browser || !store.requested() || !session) {
        return;
      }
      try {
        const [offers, throws] = await Promise.all([
          firstValueFrom(store._service.effects()),
          firstValueFrom(store._service.throws()),
        ]);
        // The session may have changed while the answer was on its way
        if (store._session.token() === session) {
          patchState(store, { offers, throws });
        }
      } catch {
        // What there was is kept: the next request tries again
      }
    }

    return {
      load,
      /** Something needs it: it is asked for now and with each new session */
      show(): void {
        patchState(store, { requested: true });
      },
      /** The effect a type of ball is thrown with: the one chosen if it is still owned */
      effectIdFor(ball: string): string {
        const id = store.chosen().get(ball);
        return id && store.owned().has(id) ? id : DEFAULT_EFFECT_ID;
      },
      /** The ball whose flight, impact and particles a throw of this one plays */
      effectFor(ball: string): BallDefinition {
        const id = store.chosen().get(ball);
        const found = id && store.owned().has(id) ? effectOf(id) : null;
        return found?.ball ?? DEFAULT_BALL;
      },
      /** Chooses the effect of a type of ball; the answer is kept as the server gives it */
      async choose(ballType: string, effectId: string): Promise<ThrowOutcome> {
        try {
          const saved = await store._queue.run(() =>
            firstValueFrom(store._service.setThrow(ballType, effectId)),
          );
          patchState(store, ({ throws }) => ({
            throws: [...throws.filter((t) => t.ballType !== ballType), saved],
          }));
          return 'set';
        } catch (error) {
          const status = error instanceof HttpErrorResponse ? error.status : null;
          return status === 409 ? 'notYours' : status === 404 ? 'unknown' : 'failed';
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own, asked for once something needs it
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { offers: null, throws: [] });
          void store.load();
          if (store.requested()) {
            void store._shinyShop.load();
          }
        });
      });
    },
  }),
);
