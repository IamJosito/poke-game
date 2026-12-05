import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, Subscription } from 'rxjs';
import { PokemonDetail } from '../models/pokemon-detail.model';
import { PokemonDetailService } from '../services/pokemon-detail.service';
import { SoundService } from '../sound/sound.service';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';

/** The minigames that can be played so far */
export const MINIGAMES = ['circle', 'memory', 'reflex'] as const;

export type Minigame = (typeof MINIGAMES)[number];

/**
 * The wild Pokémon in front of the trainer, and the minigame it is to be caught with,
 * drawn at random for each one. Provided by whoever holds the minigames.
 */
@Injectable()
export class WildEncounter {
  private readonly pokemonStore = inject(PokemonStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly details = inject(PokemonDetailService);
  private readonly sound = inject(SoundService);
  private readonly destroyRef = inject(DestroyRef);

  /** Only set once everything about the Pokémon is known */
  private readonly met = signal<{ id: number; detail: PokemonDetail; game: Minigame } | null>(null);
  private readonly pending = signal(false);
  private readonly failure = signal<number | null>(null);
  private readonly arrivals = new Subject<void>();
  private lookup: Subscription | null = null;

  readonly wild = computed(
    () => this.pokemonStore.pokemons().find(({ id }) => id === this.met()?.id) ?? null,
  );
  readonly detail = computed(() => this.met()?.detail ?? null);
  readonly game = computed(() => this.met()?.game ?? null);
  readonly uncaught = computed(() =>
    this.pokemonStore.pokemons().filter(({ id }) => !this.captureStore.capturedIds().has(id)),
  );
  /** The next Pokémon is on its way; the current one stays until it arrives */
  readonly searching = this.pending.asReadonly();
  /** The Pokémon whose details could not be loaded */
  readonly failedId = this.failure.asReadonly();
  /** Fires as a new Pokémon is about to appear, so a game can go back to its start */
  readonly arrived = this.arrivals.asObservable();

  /** Picks a random uncaught Pokémon, a different one than the current one if possible */
  readonly search = (): void => {
    const others = this.uncaught().filter(({ id }) => id !== this.met()?.id);
    const pool = others.length ? others : this.uncaught();
    const next = pool[Math.floor(Math.random() * pool.length)];
    if (next) {
      this.lookFor(next.id);
    }
  };

  /** Asks for the details first, so the Pokémon, its game and its types show at once */
  readonly lookFor = (id: number): void => {
    this.pending.set(true);
    this.failure.set(null);
    this.lookup?.unsubscribe();
    this.lookup = this.details
      .detail(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.arrivals.next();
          const game = MINIGAMES[Math.floor(Math.random() * MINIGAMES.length)];
          this.met.set({ id, detail, game });
          this.pending.set(false);
          this.sound.play('appear');
        },
        error: () => {
          this.pending.set(false);
          this.failure.set(id);
        },
      });
  };
}
