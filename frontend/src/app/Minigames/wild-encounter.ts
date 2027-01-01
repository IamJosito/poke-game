import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  InjectionToken,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, from, Observable, of, Subject, Subscription } from 'rxjs';
import { LEGENDARIES } from '../catalog/species';
import { TranslationKey } from '../i18n/translations';
import { CaughtItem, Encounter } from '../models/capture.model';
import { PokemonDetail } from '../models/pokemon-detail.model';
import { PokemonDetailService } from '../services/pokemon-detail.service';
import { ImagePreloaderService } from '../services/image-preloader.service';
import { Earnings } from '../models/wallet.model';
import { MoneyEffectsService, WalletHold } from '../shared/Wallet/money-effects.service';
import { SoundService } from '../sound/sound.service';
import { ArcadeStore } from '../store/arcade.store';
import { CaptureStore } from '../store/capture.store';
import { HeldItemStore } from '../store/held-item.store';
import { InventoryStore } from '../store/inventory.store';
import { PokemonStore } from '../store/pokemon.store';
import { ReputationStore } from '../store/reputation.store';
import { PageClock } from '../shared/Standby/page-clock';
import { GameActivity } from './game-activity';

/** The minigames that can be played so far */
export const MINIGAMES = ['circle', 'memory', 'reflex', 'battle'] as const;

export type Minigame = (typeof MINIGAMES)[number];

/**
 * Story mode is where the Pokémon of the Pokédex are caught, always with the same minigame.
 * Arcade mode is only for fun: any minigame can be picked and nothing is saved.
 */
export type EncounterMode = 'story' | 'arcade';

export const ENCOUNTER_MODE = new InjectionToken<EncounterMode>('ENCOUNTER_MODE', {
  factory: () => 'story',
});

/** The minigame of the story mode, until it is reworked */
export const STORY_MINIGAME: Minigame = 'circle';

/** What the card of a won round tells, once the server has answered */
export type RoundResult = {
  /** Nothing when the server could not be asked */
  earned?: Earnings;
  /** This capture beat the record of the minigame */
  record: boolean;
  /** Which copy of its species it is; `null` when it was not kept */
  copy: number | null;
  /** The item it held, which is in the Bag or paid */
  heldItem?: CaughtItem | null;
};

/**
 * The wild Pokémon in front of the trainer and the minigame it is met with. Provided by
 * whoever holds the minigames, with the mode they are played in.
 */
@Injectable()
export class WildEncounter {
  private readonly pokemonStore = inject(PokemonStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly arcade = inject(ArcadeStore);
  private readonly inventory = inject(InventoryStore);
  private readonly heldItems = inject(HeldItemStore);
  private readonly reputation = inject(ReputationStore);
  private readonly details = inject(PokemonDetailService);
  private readonly sound = inject(SoundService);
  private readonly preloader = inject(ImagePreloaderService);
  private readonly clock = inject(PageClock);
  private readonly money = inject(MoneyEffectsService);
  readonly mode = inject(ENCOUNTER_MODE);
  /** What a minigame says when it is won: in the arcade the Pokémon is not kept, so it is not caught */
  readonly wonKey: TranslationKey = this.mode === 'arcade' ? 'arcade.cleared' : 'capture.caught';
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Only set once everything about the Pokémon is known. In the story mode it comes with the
   * encounter the server made, which the arcade does without
   */
  private readonly met = signal<{
    id: number;
    detail: PokemonDetail;
    encounter: Encounter | null;
  } | null>(null);
  /** The last encounter of the server, kept while the details of its Pokémon are asked for */
  private next: Encounter | null = null;
  private readonly chosen = signal<Minigame | null>(null);
  private readonly won = signal(false);
  private readonly pending = signal(false);
  private readonly failure = signal<number | null>(null);
  private readonly noEncounter = signal(false);
  private readonly unkept = signal(false);
  private readonly gone = signal(false);
  /** The Pokémon in front was caught or fled: the round is over until the next one shows up */
  private readonly ended = signal(false);
  private readonly arrivals = new Subject<void>();
  private lookup: Subscription | null = null;
  private readonly end = signal<'won' | 'fled' | null>(null);
  private readonly running = signal(false);
  private readonly uncovered = signal(false);
  private readonly outcome = signal<RoundResult | null>(null);
  /** The Pokémon that comes next, asked for while the round is being closed */
  private upcoming: { id?: number; encounter?: Promise<Encounter | null> } | null = null;
  private wallet: WalletHold | null = null;

  /** How the round that is being closed ended, until the next Pokémon shows up */
  readonly closing = this.end.asReadonly();
  /** The celebration, or the escape, is being acted out */
  readonly acting = this.running.asReadonly();
  readonly result = this.outcome.asReadonly();
  /** Whether the Pokémon in front is shown, not as a silhouette */
  readonly shown = computed(
    () => this.uncovered() || this.owned() || (this.won() && !this.running()),
  );

  readonly wild = computed(
    () => this.pokemonStore.pokemons().find(({ id }) => id === this.met()?.id) ?? null,
  );
  readonly detail = computed(() => this.met()?.detail ?? null);
  /** Level of the Pokémon in front; the arcade has none */
  readonly level = computed(() => this.met()?.encounter?.level ?? null);
  /** Whether the server made the Pokémon in front shiny */
  readonly wildShiny = computed(() => this.met()?.encounter?.shiny === true);
  /** Caught and paid, but not kept: the Boxes are full */
  readonly notKept = this.unkept.asReadonly();
  /** The encounter in front cannot be caught any more, so only another one can be looked for */
  readonly lost = this.gone.asReadonly();
  /** The server could not be asked for a wild Pokémon */
  readonly searchFailed = this.noEncounter.asReadonly();
  /** The minigame in play: always the story one there, the picked one in the arcade */
  readonly game = computed(() => (this.met() ? this.chosen() : null));
  /** The minigame picked in the arcade, even while there is no Pokémon yet */
  readonly picked = this.chosen.asReadonly();
  /** Whether the Pokémon in front has been caught, which in the arcade does not keep it */
  readonly caught = this.won.asReadonly();
  /** Whether the trainer already has the Pokémon in front, in the arcade too */
  readonly owned = computed(() => {
    const id = this.met()?.id;
    return id !== undefined && this.captureStore.capturedIds().has(id);
  });
  /** The ones that can show up: any, but the legendary ones the trainer already has */
  readonly available = computed(() =>
    this.pokemonStore
      .pokemons()
      .filter(
        ({ id }) =>
          this.mode === 'arcade' ||
          !(LEGENDARIES.includes(id) && this.captureStore.capturedIds().has(id)),
      ),
  );
  /**
   * The berries whose effects apply to the wild: those working, only in the story mode, so the
   * arcade stays the same for every trainer
   */
  readonly berries = computed(() =>
    this.mode === 'story' ? this.inventory.workingBerries() : [],
  );
  /** The next Pokémon is on its way; the current one stays until it arrives */
  readonly searching = this.pending.asReadonly();
  /** The Pokémon whose details could not be loaded */
  readonly failedId = this.failure.asReadonly();
  /** Fires as a new Pokémon is about to appear, so a game can go back to its start */
  readonly arrived = this.arrivals.asObservable();

  /** Arcade only: starts playing a minigame with a new wild Pokémon */
  readonly play = (game: Minigame): void => {
    this.chosen.set(game);
    void this.arcade.startGame(game);
    this.search();
  };

  constructor() {
    // The berry working is in the inventory
    if (this.mode === 'story') {
      this.inventory.show();
    }
    // Leaving the arcade ends the game being played, which pays it; leaving the story loses its streak
    this.destroyRef.onDestroy(() => {
      this.payAll();
      this.endArcadeGame();
      this.loseStoryStreak();
    });
    // Nothing pops up over a round being played
    const activity = inject(GameActivity);
    effect(() => activity.set(this.game() !== null && (!this.ended() || this.running())));
    effect(() => activity.arcade.set(this.mode === 'arcade' ? this.game() : null));
    this.destroyRef.onDestroy(() => {
      activity.set(false);
      activity.arcade.set(null);
    });
  }

  /** Arcade only: goes back to choosing a minigame, which ends the game being played */
  readonly stop = (): void => {
    this.endArcadeGame();
    this.lookup?.unsubscribe();
    this.pending.set(false);
    this.failure.set(null);
    this.chosen.set(null);
    this.met.set(null);
    this.next = null;
    this.won.set(false);
    this.ended.set(false);
    this.upcoming = null;
    this.close();
  };

  readonly reveal = (): void => this.uncovered.set(true);

  /** The celebration, or the escape, is over */
  readonly settle = (): void => this.running.set(false);

  /** A coin of the celebration reaches the wallet, which counts that much more */
  readonly payCoin = (coin: number, coins: number): void => this.wallet?.step(coin, coins);

  /** The wallet goes back to showing the balance as it is */
  readonly payAll = (): void => {
    this.wallet?.release();
    this.wallet = null;
  };

  /** Leaves the end of the round behind */
  private readonly close = (): void => {
    this.payAll();
    this.end.set(null);
    this.running.set(false);
    this.uncovered.set(false);
    this.outcome.set(null);
  };

  private begin(end: 'won' | 'fled'): void {
    this.close();
    this.end.set(end);
    this.running.set(true);
    if (end === 'won') {
      this.wallet = this.money.hold();
    } else {
      this.uncovered.set(true);
    }
  }

  /**
   * Catches the encounter in front in the story mode, which pays for it, a shiny one more; in the
   * arcade it only counts for the ranking and the pay of the game
   */
  readonly capture = async (pokemonId: number, ball?: string): Promise<void> => {
    this.ended.set(true);
    const met = this.met();
    if (this.mode === 'arcade') {
      if (met?.id !== pokemonId) {
        void this.arcade.registerCapture(pokemonId, ball);
        return;
      }
      this.begin('won');
      this.won.set(true);
      const before = this.arcade.newRecord();
      const earned = await this.arcade.registerCapture(pokemonId, ball);
      if (this.met() === met) {
        this.outcome.set({ earned, record: !before && this.arcade.newRecord(), copy: null });
        this.prepare();
      }
      return;
    }
    if (!met?.encounter || met.id !== pokemonId) {
      return;
    }
    this.begin('won');
    const outcome = await this.captureStore.capture(met.encounter.encounterId, pokemonId, ball);
    if (this.met() !== met) {
      return;
    }
    if (outcome === 'kept' || outcome === 'notKept') {
      const heldItem = this.captureStore.lastHeldItem();
      if (heldItem && heldItem.money === null) {
        // It is in the Bag, or in the berries of the inventory
        void this.heldItems.refresh();
      }
      const copy = this.captureStore.capturedCounts().get(pokemonId) ?? null;
      this.unkept.set(outcome === 'notKept');
      this.won.set(true);
      this.outcome.set({
        earned: this.captureStore.lastEarned() ?? undefined,
        record: false,
        copy: outcome === 'kept' ? copy : null,
        heldItem,
      });
      this.prepare();
    } else {
      this.close();
      this.gone.set(outcome === 'gone');
    }
  };

  /** The Pokémon got away, which ends the streak: the one of the ranking, or the reputation's */
  readonly escape = (): void => {
    this.ended.set(true);
    this.begin('fled');
    if (this.mode === 'arcade') {
      void this.arcade.registerEscape();
    } else {
      this.loseStoryStreak();
    }
  };

  /** The streak of the reputation is lost with the Pokémon that fled or the game that is left */
  private loseStoryStreak(): void {
    if (this.mode === 'story') {
      void this.reputation.resetStreak();
    }
  }

  /**
   * Asks for the next Pokémon ahead of time. In the story mode only once the capture is answered,
   * as a new encounter replaces the one before
   */
  private prepare(): void {
    if (this.mode === 'arcade') {
      const id = this.pick();
      this.upcoming = id === undefined ? null : { id };
      if (id !== undefined) {
        this.fetch(id);
      }
      return;
    }
    const encounter = this.captureStore.encounter().then(
      (next) => {
        this.fetch(next.pokemonId);
        return next;
      },
      () => null,
    );
    this.upcoming = { encounter };
  }

  private fetch(id: number): void {
    const url = this.artworkOf(id);
    if (url) {
      void this.preloader.preload([url], { concurrency: 1 });
    }
    // Kept by the service, so the arrival does not wait for it
    this.details
      .detail(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  private artworkOf(id: number): string | undefined {
    return this.pokemonStore.pokemons().find((pokemon) => pokemon.id === id)?.artworkUrl;
  }

  /** The artwork is there to be seen, or it has taken too long */
  private drawn(id: number): Observable<void> {
    const url = this.artworkOf(id);
    if (!url) {
      return of(undefined);
    }
    const arrival = this.preloader.arrival([url], this.clock);
    // The one that was asked for ahead shows up at once
    return this.preloader.has(url) ? of(undefined) : from(arrival);
  }

  /** Brings the Pokémon that was asked for ahead of time, or looks for one */
  readonly advance = (): void => {
    const upcoming = this.upcoming;
    this.upcoming = null;
    if (upcoming?.id !== undefined) {
      this.lookFor(upcoming.id);
    } else if (upcoming?.encounter) {
      this.askForEncounter(
        upcoming.encounter.then((encounter) => encounter ?? this.captureStore.encounter()),
      );
    } else {
      this.search();
    }
  };

  /** Another one than the one in front if possible, all as likely */
  private pick(): number | undefined {
    const others = this.available().filter(({ id }) => id !== this.met()?.id);
    const pool = others.length ? others : this.available();
    return pool[Math.floor(Math.random() * pool.length)]?.id;
  }

  private endArcadeGame(): void {
    if (this.mode === 'arcade') {
      void this.arcade.finishGame();
    }
  }

  /**
   * In the story mode the server makes the next Pokémon; in the arcade one is picked here, all as
   * likely, a different one than the current one if possible
   */
  readonly search = (): void => {
    if (this.mode === 'story') {
      this.askForEncounter();
      return;
    }
    const next = this.pick();
    if (next !== undefined) {
      this.lookFor(next);
    }
  };

  /** Asks for the details and the artwork first, so the Pokémon, its game and its types show at once */
  readonly lookFor = (id: number): void => {
    this.startLooking();
    const encounter = this.next?.pokemonId === id ? this.next : null;
    this.lookup = forkJoin([this.details.detail(id), this.drawn(id)])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([detail]) => {
          this.close();
          this.arrivals.next();
          this.chosen.update((game) => game ?? STORY_MINIGAME);
          this.won.set(false);
          this.ended.set(false);
          this.unkept.set(false);
          this.gone.set(false);
          this.captureStore.clearSaveError();
          this.met.set({ id, detail, encounter });
          this.pending.set(false);
          this.sound.play('appear');
        },
        error: () => {
          this.close();
          this.pending.set(false);
          this.failure.set(id);
        },
      });
  };

  private askForEncounter(request?: Promise<Encounter>): void {
    this.startLooking();
    this.lookup = from(request ?? this.captureStore.encounter())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (encounter) => {
          this.next = encounter;
          this.lookFor(encounter.pokemonId);
        },
        error: () => {
          this.close();
          this.pending.set(false);
          this.noEncounter.set(true);
        },
      });
  }

  private startLooking(): void {
    this.pending.set(true);
    this.failure.set(null);
    this.noEncounter.set(false);
    this.lookup?.unsubscribe();
  }
}
