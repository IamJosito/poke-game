import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  effect,
  inject,
  InjectionToken,
  Injector,
  PLATFORM_ID,
  untracked,
} from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { HABITAT_IMAGES } from '../Minigames/CircleCatch/habitat';
import { REFLEX_IMAGES } from '../Minigames/ReflexCatch/reflex-scene';
import { ImageCacheService } from '../services/image-cache.service';
import { ImagePreloaderService } from '../services/image-preloader.service';
import { LanguageService } from '../services/language.service';
import { SessionStorageService } from '../services/session-storage.service';
import { POKEMON_TYPES, typeIconUrl } from '../shared/TypeLabel/type-style';
import { CaptureStore } from './capture.store';
import { PokemonStore } from './pokemon.store';

export const LOADING_TIMINGS = new InjectionToken('LOADING_TIMINGS', {
  providedIn: 'root',
  factory: () => ({
    /** Shorter than this, the loading screen would only be a flash */
    minimumMs: 600,
    /** The app opens anyway after this, while the remaining images keep arriving */
    maximumMs: 60_000,
  }),
});

/** The images come over HTTP/2, which carries about this many requests at once */
const CONCURRENCY = 100;
/** Share of the progress bar given to the data; the rest is for the images */
const DATA_PROGRESS = 10;

type LoadingState = {
  /** Session the app is ready for: `undefined` until the first load, `null` for guests */
  preparedToken: string | null | undefined;
  /** From 0 to 100 */
  progress: number;
};

const initialState: LoadingState = { preparedToken: undefined, progress: 0 };

/**
 * Loads what the pages need before showing them: when the app opens and after logging in.
 * Every image is asked for once; the preloader and the service worker remember them. The texts
 * of the pages arrive here too: only those of the loading screen come with the app.
 * The server cannot load anything, so prerendered pages show the loading screen.
 */
export const LoadingStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _injector: inject(Injector),
    _isBrowser: isPlatformBrowser(inject(PLATFORM_ID)),
    _session: inject(SessionStorageService),
    _imageCache: inject(ImageCacheService),
    _language: inject(LanguageService),
    _preloader: inject(ImagePreloaderService),
    _pokemonStore: inject(PokemonStore),
    _captureStore: inject(CaptureStore),
    _timings: inject(LOADING_TIMINGS),
  })),
  withComputed(({ _session, preparedToken }) => ({
    // Computed from the token so the screen is up as soon as somebody logs in
    active: computed(() => {
      const token = _session.token();
      const prepared = preparedToken();
      return prepared === undefined || (token !== null && token !== prepared);
    }),
  })),
  withMethods((store) => {
    let latestRun = 0;

    const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

    function until(condition: () => boolean): Promise<void> {
      return new Promise((resolve) => {
        const watcher = effect(
          () => {
            if (condition()) {
              watcher.destroy();
              resolve();
            }
          },
          { injector: store._injector },
        );
      });
    }

    async function loadEverything(token: string | null, isCurrent: () => boolean): Promise<void> {
      const pokemonStore = store._pokemonStore;
      if (pokemonStore.error()) {
        pokemonStore.reload();
      }
      await Promise.all([
        until(() => !pokemonStore.loading() && !store._captureStore.loading()),
        store._imageCache.ready(),
        store._language.ready(),
      ]);
      if (!isCurrent()) {
        return;
      }
      patchState(store, { progress: DATA_PROGRESS });

      const pokemons = pokemonStore.pokemons();
      // Together the artworks weigh over 20 MB, so a visitor without an account loads them as they
      // come across them, and so does a user who asked the browser to save data
      const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
      const artworks = token && !connection?.saveData ? pokemons : [];
      const urls = [
        ...pokemons.map(({ spriteUrl }) => spriteUrl),
        // The scenes of the home and the access screens
        ...['dia', 'noche', 'mapa', 'ghost'].map((name) => `assets/ui/${name}.png`),
        // So a landscape and the types are there the moment a Pokémon appears
        ...POKEMON_TYPES.map(typeIconUrl),
        ...HABITAT_IMAGES,
        ...REFLEX_IMAGES,
        ...artworks.map((pokemon) => pokemon.artworkUrl),
      ];
      await store._preloader.preload(urls, {
        concurrency: CONCURRENCY,
        keepGoing: isCurrent,
        onProgress: (done, total) => {
          if (isCurrent()) {
            const progress = DATA_PROGRESS + Math.round(((100 - DATA_PROGRESS) * done) / total);
            patchState(store, { progress });
          }
        },
      });
    }

    return {
      async _load(token: string | null): Promise<void> {
        const run = ++latestRun;
        const isCurrent = () => run === latestRun && store._session.token() === token;
        patchState(store, { progress: 0 });

        const { minimumMs, maximumMs } = store._timings;
        await Promise.race([
          Promise.all([loadEverything(token, isCurrent), delay(minimumMs)]),
          delay(maximumMs),
        ]);
        if (!isCurrent()) {
          return;
        }
        patchState(store, { preparedToken: token });
      },
    };
  }),
  withHooks({
    onInit(store) {
      if (!store._isBrowser) {
        return;
      }
      effect(() => {
        const token = store._session.token();
        untracked(() => {
          if (store.active()) {
            void store._load(token);
          }
        });
      });
    },
  }),
);
