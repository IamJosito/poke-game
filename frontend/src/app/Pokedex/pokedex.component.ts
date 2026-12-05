import { DecimalPipe } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Pokemon } from '../models/pokemon.model';
import { PokeBallComponent } from '../shared/PokeBall/poke-ball';
import { PokemonArtworkComponent } from '../shared/PokemonArtwork/pokemon-artwork';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { PokedexEntryComponent } from './PokedexEntry/pokedex-entry';
import { ReleaseCaptchaComponent } from './ReleaseCaptcha/release-captcha';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

/** Rows skipped with Page Up and Page Down */
const PAGE_SIZE = 8;

@Component({
  selector: 'app-pokedex',
  templateUrl: './pokedex.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DecimalPipe,
    RouterLink,
    Button,
    ScreenComponent,
    PokeBallComponent,
    PokemonArtworkComponent,
    PokedexEntryComponent,
    ReleaseCaptchaComponent,
  ],
})
export class PokedexComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  protected readonly authStore = inject(AuthStore);

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly selectedIndex = signal(0);
  protected readonly selected = computed(
    () => this.pokemonStore.pokemons()[this.selectedIndex()] ?? null,
  );

  /** Pokémon waiting for the captcha to be solved before it is released */
  protected readonly releaseCandidate = signal<Pokemon | null>(null);

  constructor() {
    // The arrow keys work as soon as the list shows up, and again after the captcha closes
    afterRenderEffect(() => {
      if (!this.releaseCandidate()) {
        this.list()?.nativeElement.focus({ preventScroll: true });
      }
    });
  }

  protected askToRelease(pokemon: Pokemon): void {
    this.releaseCandidate.set(pokemon);
  }

  protected cancelRelease(): void {
    this.releaseCandidate.set(null);
  }

  protected release(pokemon: Pokemon): void {
    this.releaseCandidate.set(null);
    this.captureStore.release(pokemon.id);
  }

  protected select(index: number): void {
    this.selectedIndex.set(index);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const last = this.pokemonStore.pokemons().length - 1;
    const current = this.selectedIndex();
    const targets: Record<string, number> = {
      ArrowUp: current - 1,
      ArrowDown: current + 1,
      PageUp: current - PAGE_SIZE,
      PageDown: current + PAGE_SIZE,
      Home: 0,
      End: last,
    };
    const target = targets[event.key];
    if (target === undefined) {
      return;
    }

    event.preventDefault();
    const index = Math.min(Math.max(target, 0), last);
    this.select(index);
    // Missing in the test DOM, hence the optional call
    this.list()?.nativeElement.children[index]?.scrollIntoView?.({ block: 'nearest' });
  }
}
