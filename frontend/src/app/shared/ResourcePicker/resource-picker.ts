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
import {
  heldItem,
  HeldItem,
  isGlobalItem,
  isHeldBerry,
  loadHeldItems,
  raresFirst,
} from '../../catalog/held-items';
import { TranslationKey } from '../../i18n/translations';
import { BALLS } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { AdminResource } from '../../models/admin.model';
import { LanguageService } from '../../services/language.service';
import { SoundService } from '../../sound/sound.service';
import { PokemonStore } from '../../store/pokemon.store';
import { MATERIALS, RECIPES, recipeItemId } from '../../Workshop/workshop-items';
import { FilterChipsComponent, FilterOption } from '../FilterChips/filter-chips';
import {
  PICKED_LEVEL,
  resourceMax,
  ResourceRef,
  resourceView,
  ResourceView,
} from '../resources/resource-view';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { SpriteListDirective, SpritePlaceDirective } from '../SpriteList/sprite-list';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { BERRIES, berryOf } from '../Wallet/berries';

/** How many of each chosen resource the batch starts with */
export const PICKED_QUANTITY = 10;

type Category = 'balls' | 'berries' | 'objects' | 'materials' | 'recipes' | 'coins' | 'pokemon';

const CATEGORY_KEYS: Record<Category, TranslationKey> = {
  balls: 'adminResources.balls',
  berries: 'adminResources.berries',
  objects: 'adminResources.objects',
  materials: 'adminResources.materials',
  recipes: 'adminResources.recipes',
  coins: 'resourcePicker.coins',
  pokemon: 'resourcePicker.pokemon',
};

/** A card of the grid */
type Tile = ResourceView & {
  category: Category;
  resource: ResourceRef;
  label: string;
  /** Why it cannot be chosen: only for the items there is one of */
  taken: TranslationKey | null;
  rare: boolean;
};

/**
 * Modal to choose several resources at once: balls, berries, items to hold, Workshop materials and recipes,
 * currencies and Pokémon, searched by name or filtered by kind. It keeps the same height whatever
 * it shows. The Pokémon chosen are all shiny or none. With `holding` it chooses instead the one item
 * or berry a Pokémon will hold.
 */
@Component({
  selector: 'app-resource-picker',
  templateUrl: './resource-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    FilterChipsComponent,
    PgIconComponent,
    SpriteListDirective,
    SpritePlaceDirective,
  ],
})
export class ResourcePickerComponent {
  private readonly languageService = inject(LanguageService);
  private readonly sound = inject(SoundService);
  protected readonly pokemonStore = inject(PokemonStore);

  /** What the button that adds says, with the `count` chosen */
  readonly addKey = input<TranslationKey>('resourcePicker.add');
  /** Whether Pokémon can be chosen; the admin gives them with all their data in another section */
  readonly pokemon = input(true);
  /** Only one item or berry, for a Pokémon to hold */
  readonly holding = input(false);
  /** Items to hold the account has already, which cannot be given again */
  readonly owned = input<ReadonlySet<string>>(new Set());
  /** What the batch has already */
  readonly batch = input<readonly AdminResource[]>([]);
  readonly added = output<AdminResource[]>();
  readonly closed = output<void>();

  private readonly picked = signal<Category | null>(null);
  protected readonly category = computed(
    () => this.picked() ?? (this.holding() ? 'objects' : 'balls'),
  );
  protected readonly query = signal('');
  protected readonly shiny = signal(false);
  /** Ids of the cards chosen, kept while other filters show */
  private readonly chosen = signal<ReadonlySet<string>>(new Set());

  protected readonly categories = computed((): FilterOption[] =>
    Object.entries(CATEGORY_KEYS)
      .filter(([id]) => this.offers(id as Category))
      .map(([id, key]) => ({ id, label: this.languageService.translate(key) })),
  );

  private readonly heldItems = signal<readonly HeldItem[]>([]);
  private readonly batched = computed(
    () => new Set(this.batch().flatMap(({ itemId, heldItem }) => [itemId, heldItem])),
  );

  private readonly tiles = computed((): Tile[] => {
    const shiny = this.shiny();
    const pokemons = this.pokemonStore.pokemons();
    const of = (category: Category, resources: ResourceRef[]): Tile[] =>
      resources.map((resource) => {
        const view = resourceView(resource, this.languageService, pokemons)!;
        const number = String(resource.pokemonId).padStart(3, '0');
        return {
          ...view,
          category,
          resource,
          taken: category === 'objects' ? this.taken(resource.itemId!) : null,
          rare: category === 'objects' && heldItem(resource.itemId!)?.rarity === 'rare',
          label: resource.pokemonId ? `#${number} ${view.name}` : view.name,
        };
      });
    const held = raresFirst(this.heldItems()).map(({ id }) => id);
    // A global item is given to an account, never to a Pokémon to hold
    const objects = held.filter((id) => !isHeldBerry(id) && !(this.holding() && isGlobalItem(id)));
    const battleBerries = held.filter((id) => isHeldBerry(id) && !berryOf(id));
    const items = (ids: readonly string[]) => ids.map((itemId) => ({ itemId }));
    const tiles = [
      ...of('balls', items(BALLS.map(({ name }) => name))),
      ...of('berries', items([...BERRIES.map(({ id }) => id), ...battleBerries])),
      ...of('objects', items(objects)),
      ...of('materials', items(MATERIALS)),
      ...of('recipes', items(RECIPES.map(({ ball }) => recipeItemId(ball)))),
      ...of('coins', [{ currency: 'pokedollars' }, { currency: 'shinyTokens' }]),
      ...(this.pokemon()
        ? of(
            'pokemon',
            pokemons.map(({ id }) => ({ pokemonId: id, shiny })),
          )
        : []),
    ];
    return tiles.filter(({ category }) => this.offers(category));
  });

  /** A search looks in every kind; without it, only the chosen filter shows */
  protected readonly visible = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.tiles().filter((tile) =>
      query ? tile.label.toLowerCase().includes(query) : tile.category === this.category(),
    );
  });
  protected readonly showsPokemon = computed(() =>
    this.query().trim()
      ? this.visible().some(({ category }) => category === 'pokemon')
      : this.category() === 'pokemon',
  );
  protected readonly showsObjects = computed(() =>
    this.visible().some(({ category }) => category === 'objects'),
  );
  protected readonly searchKey = computed((): TranslationKey =>
    this.holding() ? 'resourcePicker.searchItem' : 'resourcePicker.search',
  );
  protected readonly count = computed(() => this.chosen().size);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
    void loadHeldItems().then((items) => this.heldItems.set(items));
  }

  private offers(category: Category): boolean {
    return this.holding()
      ? category === 'objects' || category === 'berries'
      : this.pokemon() || category !== 'pokemon';
  }

  private taken(id: string): TranslationKey | null {
    if (this.owned().has(id)) {
      return 'resourcePicker.owned';
    }
    return this.batched().has(id) ? 'resourcePicker.inBatch' : null;
  }

  protected chooseCategory(id: string): void {
    this.picked.set(id as Category);
    this.query.set('');
  }

  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected isChosen(tile: Tile): boolean {
    return this.chosen().has(idOf(tile));
  }

  protected toggle(tile: Tile): void {
    const ids = new Set(this.holding() && !this.isChosen(tile) ? [] : this.chosen());
    if (!ids.delete(idOf(tile))) {
      ids.add(idOf(tile));
    }
    this.chosen.set(ids);
  }

  protected add(): void {
    const resources = this.tiles()
      .filter((tile) => this.isChosen(tile))
      .map(({ resource }) => ({
        ...resource,
        ...(resource.pokemonId ? { level: PICKED_LEVEL } : {}),
        quantity: Math.min(PICKED_QUANTITY, resourceMax(resource)),
      }));
    this.sound.play('select');
    this.added.emit(resources);
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}

/** The card a choice belongs to, which the shiny switch does not change */
function idOf({ resource }: Tile): string {
  return resource.itemId ?? resource.currency ?? String(resource.pokemonId);
}
