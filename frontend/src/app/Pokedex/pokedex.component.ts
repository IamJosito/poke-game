import { NgOptimizedImage } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router } from '@angular/router';
import { GENERATIONS, isOf, regionKey } from '../catalog/generations';
import { loadSpeciesTypes, SpeciesTypes } from '../catalog/pokedex-catalog';
import { Pokemon } from '../models/pokemon.model';
import { LanguageService } from '../services/language.service';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { SelectOption } from '../shared/SearchSelect/search-select';
import { SelectMenuComponent } from '../shared/SelectMenu/select-menu';
import { SpeciesNumberPipe } from '../shared/SpeciesNumberPipe/species-number.pipe';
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
/** Option of the whole National Pokédex; the others are the numbers of the generations */
const NATIONAL = 'national';
/** Entries from the top with their sprite from the start: more than any screen shows at once */
const FIRST_SPRITES = 60;
/** How far from what is on screen the sprites are asked for, in heights of the list */
const SPRITES_AHEAD = '150% 0px';

@Component({
  selector: 'app-pokedex',
  templateUrl: './pokedex.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    SpeciesNumberPipe,
    NgOptimizedImage,
    ScreenComponent,
    PgIconComponent,
    SelectMenuComponent,
    TypeLabelComponent,
  ],
})
export class PokedexComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  private readonly sound = inject(SoundService);
  private readonly router = inject(Router);
  private readonly position = inject(PokedexPosition);
  private readonly language = inject(LanguageService);
  private readonly generations = inject(GENERATIONS);
  private readonly phone = inject(PHONE_SCREEN);
  /** Missing in the test DOM, where every sprite is there from the start */
  private readonly lazy = typeof IntersectionObserver !== 'undefined';

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly rows = viewChildren<ElementRef<HTMLElement>>('row');

  /** Number of the generation on screen, or null for all of them */
  private readonly generationNumber = signal(this.position.generation);
  /** The one on screen; with a single one in the game, everything belongs to it */
  private readonly generation = computed(
    () =>
      this.generations.find(({ number }) => number === this.generationNumber()) ??
      (this.generations.length === 1 ? this.generations[0] : null),
  );
  /** Nothing to choose from until there are two */
  protected readonly choosable = this.generations.length > 1;
  protected readonly option = computed(() => String(this.generationNumber() ?? NATIONAL));
  protected readonly options = computed((): SelectOption[] => [
    { id: NATIONAL, label: this.language.translate('pokedex.everyGeneration') },
    ...this.generations.map((generation) => ({
      id: String(generation.number),
      label: this.language.translate('pokedex.oneGeneration', {
        number: generation.number,
        region: this.language.translate(regionKey(generation)),
      }),
    })),
  ]);
  protected readonly heading = computed(() => {
    const generation = this.generation();
    return generation
      ? this.language.translate('pokedex.regional', {
          region: this.language.translate(regionKey(generation)),
        })
      : this.language.translate('pokedex.national');
  });

  /** The Pokémon of the generation on screen */
  protected readonly pokemons = computed(() => {
    const pokemons = this.pokemonStore.pokemons();
    const generation = this.generation();
    return generation && this.choosable
      ? pokemons.filter(({ id }) => isOf(generation, id))
      : pokemons;
  });
  protected readonly caught = computed(() => {
    const ids = this.captureStore.capturedIds();
    return this.pokemons().filter(({ id }) => ids.has(id)).length;
  });

  private readonly selectedId = signal(this.position.selectedId);
  protected readonly selected = computed(() => {
    const pokemons = this.pokemons();
    return pokemons.find((pokemon) => pokemon.id === this.selectedId()) ?? pokemons[0] ?? null;
  });

  private readonly speciesTypes = signal<SpeciesTypes | null>(null);
  protected readonly types = computed(() => this.speciesTypes()?.[this.selected()?.id ?? 0] ?? []);

  /** Species whose sprite is on screen or was near it, which keep it */
  private readonly near = signal<ReadonlySet<number>>(new Set(this.position.near));

  constructor() {
    void loadSpeciesTypes().then((loaded) => this.speciesTypes.set(loaded));
    // The arrow keys work as soon as the list shows up, which is left where it was
    afterRenderEffect(() => {
      const list = this.list()?.nativeElement;
      if (list) {
        list.scrollTop = this.position.scrollTop;
        list.focus({ preventScroll: true });
      }
    });
    // The sprites are asked for a bit before they are scrolled to, not all at once
    afterRenderEffect((onCleanup) => {
      const root = this.list()?.nativeElement;
      const rows = this.rows();
      if (!root || !this.lazy) {
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          const seen = entries.filter(({ isIntersecting }) => isIntersecting);
          this.bring(seen.map(({ target }) => Number((target as HTMLElement).dataset['species'])));
        },
        { root, rootMargin: SPRITES_AHEAD },
      );
      rows.forEach(({ nativeElement }) => observer.observe(nativeElement));
      onCleanup(() => observer.disconnect());
    });
  }

  /** Whether the entry in that place of the list shows its sprite already */
  protected hasSprite(index: number, id: number): boolean {
    return !this.lazy || index < FIRST_SPRITES || this.near().has(id);
  }

  private bring(ids: readonly number[]): void {
    if (ids.some((id) => !this.near().has(id))) {
      this.near.update((near) => new Set([...near, ...ids]));
      this.position.near = this.near();
    }
  }

  /** The list starts over with the first Pokémon of the generation */
  protected show(option: string): void {
    if (option === this.option()) {
      return;
    }
    const generation = option === NATIONAL ? null : Number(option);
    this.sound.play('select');
    this.position.show(generation);
    this.generationNumber.set(generation);
    this.selectedId.set(null);
    this.list()!.nativeElement.scrollTop = 0;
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

    const pokemons = this.pokemons();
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
    // A jump gets there before the list tells what is on screen
    this.bring(
      pokemons.slice(Math.max(index - FIRST_SPRITES, 0), index + FIRST_SPRITES).map(({ id }) => id),
    );
    // Missing in the test DOM, hence the optional call
    this.list()?.nativeElement.children[index]?.scrollIntoView?.({ block: 'nearest' });
  }
}
