import { DecimalPipe, NgOptimizedImage } from '@angular/common';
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
import { Router } from '@angular/router';
import { loadCatalog, PokedexCatalog } from '../catalog/pokedex-catalog';
import { Pokemon } from '../models/pokemon.model';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { SoundService } from '../sound/sound.service';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { PokedexPosition } from './pokedex-position';

/** Columns of the grid on phones and on wide screens */
const PHONE_COLUMNS = 3;
const COLUMNS = 6;
/** Rows skipped with Page Up and Page Down */
const PAGE_ROWS = 3;

@Component({
  selector: 'app-pokedex',
  templateUrl: './pokedex.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DecimalPipe,
    NgOptimizedImage,
    ScreenComponent,
    PgIconComponent,
    TypeLabelComponent,
  ],
})
export class PokedexComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  private readonly sound = inject(SoundService);
  private readonly router = inject(Router);
  private readonly position = inject(PokedexPosition);
  private readonly phone = inject(PHONE_SCREEN);

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly selectedId = signal(this.position.selectedId);
  protected readonly selected = computed(() => {
    const pokemons = this.pokemonStore.pokemons();
    return pokemons.find((pokemon) => pokemon.id === this.selectedId()) ?? pokemons[0] ?? null;
  });

  private readonly catalog = signal<PokedexCatalog | null>(null);
  protected readonly types = computed(
    () => this.catalog()?.species[this.selected()?.id ?? 0] ?? [],
  );

  constructor() {
    void loadCatalog().then((loaded) => this.catalog.set(loaded));
    // The arrow keys work as soon as the list shows up, which is left where it was
    afterRenderEffect(() => {
      const list = this.list()?.nativeElement;
      if (list) {
        list.scrollTop = this.position.scrollTop;
        list.focus({ preventScroll: true });
      }
    });
  }

  protected remember(list: HTMLElement): void {
    this.position.scrollTop = list.scrollTop;
  }

  /** Only caught Pokémon have details to show */
  protected openDetail(pokemon: Pokemon | null): void {
    if (pokemon && this.captureStore.capturedIds().has(pokemon.id)) {
      this.position.selectedId = pokemon.id;
      this.sound.play('open');
      void this.router.navigate(['/pokedex', pokemon.id]);
    }
  }

  /** A tap on a phone opens the details, as there is no panel for the chosen one */
  protected press(pokemon: Pokemon): void {
    if (this.phone()) {
      this.openDetail(pokemon);
    } else {
      this.select(pokemon);
    }
  }

  private select(pokemon: Pokemon): void {
    if (pokemon.id !== this.selected()?.id) {
      this.sound.play('cursor');
    }
    this.selectedId.set(pokemon.id);
    this.position.selectedId = pokemon.id;
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.openDetail(this.selected());
      return;
    }

    const pokemons = this.pokemonStore.pokemons();
    const current = pokemons.findIndex((pokemon) => pokemon.id === this.selected()?.id);
    const columns = this.phone() ? PHONE_COLUMNS : COLUMNS;
    const targets: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current - columns,
      ArrowDown: current + columns,
      PageUp: current - columns * PAGE_ROWS,
      PageDown: current + columns * PAGE_ROWS,
      Home: 0,
      End: pokemons.length - 1,
    };
    const target = targets[event.key];
    if (target === undefined || pokemons.length === 0) {
      return;
    }

    event.preventDefault();
    const index = Math.min(Math.max(target, 0), pokemons.length - 1);
    this.select(pokemons[index]);
    // Missing in the test DOM, hence the optional call
    this.list()?.nativeElement.children[index]?.scrollIntoView?.({ block: 'nearest' });
  }
}
