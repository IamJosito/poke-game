import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { PokemonArtworkComponent } from '../../shared/PokemonArtwork/pokemon-artwork';
import { CaptureStore } from '../../store/capture.store';
import { PokemonStore } from '../../store/pokemon.store';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/** Temporary way of capturing until the real minigames exist: one throw always succeeds */
@Component({
  selector: 'app-wild-encounter',
  templateUrl: './wild-encounter.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Button, PokemonArtworkComponent],
  host: { class: 'block' },
})
export class WildEncounterComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);

  private readonly wildId = signal<number | null>(null);
  protected readonly wild = computed(
    () => this.pokemonStore.pokemons().find(({ id }) => id === this.wildId()) ?? null,
  );
  protected readonly uncaught = computed(() =>
    this.pokemonStore.pokemons().filter(({ id }) => !this.captureStore.capturedIds().has(id)),
  );

  /** Picks a random uncaught Pokémon, a different one than the current one if possible */
  protected search(): void {
    const others = this.uncaught().filter(({ id }) => id !== this.wildId());
    const pool = others.length ? others : this.uncaught();
    this.wildId.set(pool[Math.floor(Math.random() * pool.length)]?.id ?? null);
  }
}
