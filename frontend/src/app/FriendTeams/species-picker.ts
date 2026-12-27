import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonCatalog } from '../catalog/pokedex-catalog';
import { TranslationKey } from '../i18n/translations';
import { PokemonType } from '../models/pokemon-detail.model';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { SpriteListDirective, SpritePlaceDirective } from '../shared/SpriteList/sprite-list';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { POKEMON_TYPES } from '../shared/TypeLabel/type-style';
import { PokemonStore } from '../store/pokemon.store';

/** The filters that come first; the other types that some species has go after them */
const FIRST_TYPES: readonly PokemonType[] = [
  'fire',
  'water',
  'grass',
  'electric',
  'psychic',
  'fighting',
  'ghost',
  'dragon',
];

/** Without accents, capitals, spaces nor signs, so "mr mime" finds "Mr. Mime" */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[^\p{Letter}\p{Number}]/gu, '')
    .toLowerCase();
}

/**
 * Modal to choose any species for a place of a team, with a search by name or number and a
 * filter by type. Those already in the team show greyed out.
 */
@Component({
  selector: 'app-species-picker',
  templateUrl: './species-picker.html',
  styleUrl: './species-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgOptimizedImage,
    PgIconComponent,
    SpriteListDirective,
    SpritePlaceDirective,
    TranslatePipe,
  ],
})
export class SpeciesPickerComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly catalog = input.required<CommonCatalog>();
  /** What choosing does, already translated */
  readonly message = input.required<string>();
  /** The one who leaves the place, if any */
  readonly current = input<number | null>(null);
  /** Everyone in the team, who cannot be chosen again */
  readonly taken = input<readonly number[]>([]);
  readonly picked = output<number>();
  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly type = signal<PokemonType | null>(null);
  protected readonly chosenId = signal<number | null>(null);

  protected readonly types = computed(() => {
    const used = new Set(Object.values(this.catalog().species).flat());
    const rest = POKEMON_TYPES.filter((type) => used.has(type) && !FIRST_TYPES.includes(type));
    return [...FIRST_TYPES, ...rest].map((id) => ({
      id,
      label: `types.${id}` as TranslationKey,
    }));
  });

  protected readonly rows = computed(() => {
    const query = plain(this.query());
    const number = /^\d+$/.test(query) ? Number(query) : null;
    const type = this.type();
    const taken = new Set(this.taken());
    const species = this.catalog().species;
    return this.pokemonStore
      .pokemons()
      .filter(
        ({ id, displayName }) =>
          (type === null || species[id].includes(type)) &&
          (number === null ? plain(displayName).includes(query) : id === number),
      )
      .map(({ id, displayName, spriteUrl }) => ({
        id,
        name: displayName,
        sprite: spriteUrl,
        number: `#${String(id).padStart(3, '0')}`,
        takenKey: (id === this.current()
          ? 'teams.current'
          : taken.has(id)
            ? 'teams.inTeam'
            : null) as TranslationKey | null,
      }));
  });
  /** The one marked, while the search and the filter still show it */
  protected readonly chosen = computed(
    () => this.rows().find(({ id }) => id === this.chosenId()) ?? null,
  );

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
