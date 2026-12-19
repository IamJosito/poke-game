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
import { from, Subject, Subscription } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { Encounter } from '../models/capture.model';
import { PokemonDetail } from '../models/pokemon-detail.model';
import { PokemonDetailService } from '../services/pokemon-detail.service';
import { SoundService } from '../sound/sound.service';
import { ArcadeStore } from '../store/arcade.store';
import { CaptureStore } from '../store/capture.store';
import { InventoryStore } from '../store/inventory.store';
import { PokemonStore } from '../store/pokemon.store';
import { ReputationStore } from '../store/reputation.store';
import { LEGENDARIES } from './CircleCatch/temper';
import { GameActivity } from './game-activity';

/** The minigames that can be played so far */
export const MINIGAMES = ['circle', 'memory', 'reflex'] as const;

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
  private readonly reputation = inject(ReputationStore);
  private readonly details = inject(PokemonDetailService);
  private readonly sound = inject(SoundService);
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
   * The berry whose effect applies to the wild: the one working, only in the story mode, so the
   * arcade stays the same for every trainer
   */
  readonly berry = computed(() => (this.mode === 'story' ? this.inventory.workingBerry() : null));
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
      this.endArcadeGame();
      this.loseStoryStreak();
    });
    // Nothing pops up over a round being played
    const activity = inject(GameActivity);
    effect(() => activity.set(this.game() !== null && !this.ended()));
    this.destroyRef.onDestroy(() => activity.set(false));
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
  };

  /**
   * Catches the encounter in front in the story mode, which pays for it, a shiny one more; in the
   * arcade it only counts for the ranking and the pay of the game
   */
  readonly capture = async (pokemonId: number): Promise<void> => {
    this.ended.set(true);
    const met = this.met();
    if (this.mode === 'arcade') {
      void this.arcade.registerCapture(pokemonId);
      if (met?.id === pokemonId) {
        this.won.set(true);
      }
      return;
    }
    if (!met?.encounter || met.id !== pokemonId) {
      return;
    }
    const outcome = await this.captureStore.capture(met.encounter.encounterId, pokemonId);
    if (this.met() !== met) {
      return;
    }
    if (outcome === 'kept' || outcome === 'notKept') {
      this.unkept.set(outcome === 'notKept');
      this.won.set(true);
    } else {
      this.gone.set(outcome === 'gone');
    }
  };

  /** The Pokémon got away, which ends the streak: the one of the ranking, or the reputation's */
  readonly escape = (): void => {
    this.ended.set(true);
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
    const others = this.available().filter(({ id }) => id !== this.met()?.id);
    const pool = others.length ? others : this.available();
    const next = pool[Math.floor(Math.random() * pool.length)];
    if (next) {
      this.lookFor(next.id);
    }
  };

  /** Asks for the details first, so the Pokémon, its game and its types show at once */
  readonly lookFor = (id: number): void => {
    this.startLooking();
    const encounter = this.next?.pokemonId === id ? this.next : null;
    this.lookup = this.details
      .detail(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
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
          this.pending.set(false);
          this.failure.set(id);
        },
      });
  };

  private askForEncounter(): void {
    this.startLooking();
    this.lookup = from(this.captureStore.encounter())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (encounter) => {
          this.next = encounter;
          this.lookFor(encounter.pokemonId);
        },
        error: () => {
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
