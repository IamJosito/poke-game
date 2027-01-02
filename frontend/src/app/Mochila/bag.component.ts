import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { ThemeId } from '../models/trainer.model';
import { AuthStore } from '../store/auth.store';
import {
  filterOf,
  heldItem,
  HeldItem,
  HeldItemFilter,
  heldItemIconUrl,
  isGlobalItem,
  isHeldBerry,
  loadHeldItems,
} from '../catalog/held-items';
import { PokemonCopy } from '../models/capture.model';
import { TranslationKey } from '../i18n/translations';
import { PickaxeId } from '../models/mine.model';
import { ItemDescriptionService, ItemTexts } from '../services/item-description.service';
import { LanguageService } from '../services/language.service';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { QuantityStepperComponent } from '../shared/QuantityStepper/quantity-stepper';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { HeldItemFiltersComponent } from '../shared/HeldItems/held-item-filters';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { HeldItemSlotComponent } from '../shared/HeldItems/held-item-slot';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PokeBallComponent } from '../shared/PokeBall/poke-ball';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import {
  ActiveBerryComponent,
  berryEffectText,
  berryNameKey,
} from '../shared/Wallet/ActiveBerry/active-berry';
import { BERRIES, BERRY_DURATION_MS, berryOf, berrySpriteUrl } from '../shared/Wallet/berries';
import { HeldItemStore } from '../store/held-item.store';
import { InventoryStore } from '../store/inventory.store';
import { MineStore } from '../store/mine.store';
import { TrainerStore } from '../store/trainer.store';
import { WorkshopStore } from '../store/workshop.store';
import {
  CARD_STYLES,
  findCardStyle,
  SHINY_CARD_STYLE,
  SHINY_STYLE_UPGRADE,
  SHINY_THEME,
  THEMES,
} from '../Trainer/catalog/catalog';
import { ShinyShopStore } from '../store/shiny-shop.store';
import { reportUnlock } from '../Workshop/unlock-recipe';
import {
  ballName,
  ballOfRecipe,
  isApricorn,
  MATERIALS,
  RECIPES,
  recipeItemId,
  workshopItemName,
} from '../Workshop/workshop-items';
import { BagTeamComponent } from './BagTeam/bag-team';
import { EquipDialogComponent } from './EquipDialog/equip-dialog';
import { OtherItemsComponent } from './OtherItems/other-items';
import { ItemPictureComponent, PictureKind } from './ItemPicture/item-picture';

export type BagSection = 'materials' | 'balls' | 'berries' | 'objects' | 'keys' | 'others';

/** One row of the bag, ready to show */
export type BagItem = {
  kind: PictureKind;
  id: string;
  name: string;
  image: string | null;
  /** `null` for card designs, themes and items to hold, which are had only once */
  quantity: number | null;
  inUse: boolean;
};

/** A part of the list, with a heading in the section of cards and themes */
type Group = { heading: 'bag.pickaxes' | 'bag.cards' | 'bag.themes' | null; items: BagItem[] };

const EMPTY_KEYS = {
  materials: 'bag.emptyMaterials',
  balls: 'bag.emptyBalls',
  berries: 'bag.emptyBerries',
  objects: 'bag.emptyObjects',
  keys: 'bag.emptyKeys',
  others: 'bag.emptyOthers',
} as const;

/** The sections in sight at once on phones, where the rest are behind a button */
const SECTION_PAGES: readonly (readonly BagSection[])[] = [
  ['materials', 'balls', 'berries'],
  ['objects', 'keys', 'others'],
];

const keyOf = ({ kind, id }: Pick<BagItem, 'kind' | 'id'>) => `${kind}:${id}`;

/**
 * The bag: everything the trainer owns, by sections. The chosen item is described beside the
 * list, in a card from the bottom on phones, and from there berries are used, card designs and themes worn, and
 * balls, berries, materials and recipes thrown away. Recipes are used here or in the Workshop.
 * Items and berries are given from here to the Pokémon that hold them, and the global items are turned
 * on and off. It needs an account.
 */
@Component({
  selector: 'app-bag',
  templateUrl: './bag.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    PgIconComponent,
    PokeBallComponent,
    RouterLink,
    TranslatePipe,
    ScreenComponent,
    ItemPictureComponent,
    ActiveBerryComponent,
    BagTeamComponent,
    ConfirmDialogComponent,
    EquipDialogComponent,
    OtherItemsComponent,
    HeldItemFiltersComponent,
    HeldItemIconComponent,
    HeldItemSlotComponent,
    MiniSpriteComponent,
    QuantityStepperComponent,
  ],
})
export class BagComponent {
  protected readonly inventory = inject(InventoryStore);
  private readonly shinyShop = inject(ShinyShopStore);
  private readonly trainer = inject(TrainerStore);
  private readonly workshop = inject(WorkshopStore);
  private readonly mine = inject(MineStore);
  protected readonly authStore = inject(AuthStore);
  protected readonly heldItems = inject(HeldItemStore);
  protected readonly names = inject(HeldItemNames);
  protected readonly phone = inject(PHONE_SCREEN)();
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly descriptions = inject(ItemDescriptionService);
  private readonly language = this.languageService.language;

  protected readonly section = signal<BagSection>('materials');
  /** The page of sections on phones */
  protected readonly sectionPage = signal(0);
  protected readonly sections = computed(() =>
    this.phone ? SECTION_PAGES[this.sectionPage()] : SECTION_PAGES.flat(),
  );
  protected readonly filter = signal<HeldItemFilter>('all');
  protected readonly catalog = signal<readonly HeldItem[]>([]);
  /** The item or the berry whose new holder is being chosen */
  protected readonly equipping = signal<string | null>(null);
  private readonly selectedKey = signal<string | null>(null);
  /** While the server answers to a use */
  protected readonly using = signal(false);
  /** The item being thrown away and how many units of it were chosen */
  private readonly drop = signal<{ key: string; units: number } | null>(null);

  protected readonly groups = computed((): Group[] => {
    switch (this.section()) {
      case 'balls':
        return this.group(null, this.ballItems());
      case 'berries':
        return this.group(null, this.berryItems());
      case 'objects':
        return this.group(null, this.filtered(this.objectItems()));
      case 'keys':
        return [
          ...this.group('bag.pickaxes', this.pickaxeItems()),
          ...this.group('bag.cards', this.cardItems()),
          ...this.group('bag.themes', this.themeItems()),
        ];
      default:
        return this.group(null, this.materialItems());
    }
  });

  /** Balls, berries and materials are only known once the server answers */
  protected readonly loading = computed(() => {
    if (this.section() === 'materials') {
      return !this.workshop.loaded() && !this.workshop.failed();
    }
    if (this.section() === 'objects') {
      return this.waitsForHeldItems();
    }
    return !this.inventory.loaded() && ['balls', 'berries'].includes(this.section());
  });
  private readonly waitsForHeldItems = computed(
    () => !this.heldItems.failed() && (!this.heldItems.loaded() || !this.catalog().length),
  );
  /** The items could not be asked for, and there are none from before */
  protected readonly objectsFailed = computed(
    () => this.section() === 'objects' && this.heldItems.failed() && !this.heldItems.loaded(),
  );
  /** There is something to filter */
  protected readonly objectsShown = computed(
    () => !this.loading() && this.objectItems().length > 0,
  );
  /** There are items, but none under the filter */
  protected readonly filteredOut = computed(
    () => this.section() === 'objects' && !this.groups().length && this.objectsShown(),
  );
  /** The team goes beside what its Pokémon can hold */
  protected readonly showsTeam = computed(() => ['berries', 'objects'].includes(this.section()));

  protected readonly emptyKey = computed(() => EMPTY_KEYS[this.section()]);

  protected readonly selected = computed(() => {
    const key = this.selectedKey();
    return (
      this.groups()
        .flatMap(({ items }) => items)
        .find((item) => keyOf(item) === key) ?? null
    );
  });

  /** The chosen item when its description comes from PokeAPI */
  private readonly apiItem = computed(() => {
    const item = this.selected();
    const fromApi = item && (item.kind === 'ball' || isApricorn(item.id));
    return fromApi ? item.id : null;
  });

  private readonly texts = toSignal(
    toObservable(this.apiItem).pipe(
      switchMap((id) =>
        id
          ? this.descriptions.texts(id).pipe(
              catchError(() => of<ItemTexts>({})),
              map((texts) => ({ id, texts })),
            )
          : of(null),
      ),
    ),
    { initialValue: null },
  );

  protected readonly description = computed(() => {
    const item = this.selected();
    if (!item) {
      return '';
    }
    if (item.kind === 'card-style' || item.kind === 'theme') {
      return this.languageService.translate(
        item.kind === 'theme' ? 'bag.themeDescription' : 'bag.cardDescription',
      );
    }
    if (item.kind === 'pickaxe') {
      return this.languageService.translate('bag.pickaxeDescription');
    }
    if (item.kind === 'recipe') {
      return this.languageService.translate('workshop.recipeDescription', {
        ball: ballName(ballOfRecipe(item.id)!, this.languageService),
      });
    }
    if (item.kind === 'material' && !isApricorn(item.id)) {
      return this.languageService.translate(`materialDescriptions.${item.id}` as TranslationKey);
    }
    const found = this.texts();
    if (found?.id !== item.id) {
      return this.languageService.translate('bag.loadingDescription');
    }
    return found.texts[this.language()] ?? this.languageService.translate('bag.noDescription');
  });

  /** What the chosen item does in the bag */
  protected readonly notes = computed((): string[] => {
    const item = this.selected();
    switch (item?.kind) {
      case 'ball':
        return [this.languageService.translate('bag.ballNote')];
      case 'pickaxe':
        return [this.languageService.translate('bag.pickaxeNote')];
      case 'card-style':
      case 'theme':
        return [this.languageService.translate('bag.keyNote')];
      case 'recipe':
        return this.isUnlocked(item)
          ? [this.languageService.translate('workshop.recipeUnlockedNote')]
          : [];
      default:
        return [];
    }
  });

  /** What the chosen berry does when catching; `null` for those that only work in battle */
  protected readonly captureText = computed(() => {
    const item = this.selected();
    const berry = item?.kind === 'berry' ? berryOf(item.id) : null;
    if (!berry) {
      return null;
    }
    // With «lasting berries» none replaces another, and how long they work was told when buying it
    if (this.inventory.lastingBerries()) {
      return berryEffectText(berry, this.languageService);
    }
    const texts = [
      berryEffectText(berry, this.languageService),
      this.languageService.translate('bag.captureTime', { minutes: BERRY_DURATION_MS / 60_000 }),
    ];
    if (this.inventory.activeBerry()) {
      texts.push(this.languageService.translate('berry.replaces'));
    }
    return texts.join(' ');
  });

  /** Who holds the chosen item or berry, those of the team first */
  protected readonly holder = computed((): PokemonCopy | null => {
    const item = this.selected();
    return item ? this.holderOf(item) : null;
  });

  /** The dialog of throwing away, gone if the item is */
  protected readonly dropping = computed(() => {
    const drop = this.drop();
    const item = this.selected();
    if (!drop || !item?.quantity || keyOf(item) !== drop.key) {
      return null;
    }
    const units = Math.min(drop.units, item.quantity);
    return { item, owned: item.quantity, units, left: item.quantity - units };
  });

  constructor() {
    void this.shinyShop.load();
    // A rare item just won leads to where it is
    const asked = inject(ActivatedRoute).snapshot.queryParamMap.get('section');
    const page = SECTION_PAGES.findIndex((sections) => sections.some((name) => name === asked));
    if (page >= 0) {
      this.sectionPage.set(page);
      this.section.set(asked as BagSection);
    }
    this.inventory.show();
    this.workshop.show();
    this.heldItems.show();
    void loadHeldItems().then((catalog) => this.catalog.set(catalog));
  }

  /** A recipe already unlocked cannot be used again */
  protected isUnlocked({ kind, id }: BagItem): boolean {
    return kind === 'recipe' && this.workshop.unlocked().has(ballOfRecipe(id)!);
  }

  protected sectionKey(section: BagSection) {
    return `bag.${section}` as const;
  }

  protected open(section: BagSection): void {
    this.section.set(section);
    this.selectedKey.set(null);
    this.drop.set(null);
    // Only this section shows the pickaxes, so they are asked for when it opens
    if (section === 'keys') {
      this.mine.show();
    }
  }

  /** Phones show the sections in two pages, and changing the page opens its first one */
  protected turnSections(): void {
    const page = this.sectionPage() ? 0 : 1;
    this.sectionPage.set(page);
    this.open(SECTION_PAGES[page][0]);
  }

  /** The best placed Pokémon that holds it, that of the team first */
  protected holderOf({ id, kind }: BagItem): PokemonCopy | null {
    const holders = ['berry', 'object'].includes(kind) ? this.heldItems.holders().get(id) : null;
    return holders?.find(({ teamSlot }) => teamSlot !== null) ?? holders?.[0] ?? null;
  }

  protected equipped(copy: PokemonCopy, itemId: string): void {
    this.equipping.set(null);
    this.toasts.success(
      this.languageService.translate('heldItems.given', {
        name: this.names.pokemon(copy),
        item: this.names.item(itemId),
      }),
    );
  }

  /** The item goes back to the bag */
  protected async takeOff(copy: PokemonCopy, itemId: string): Promise<void> {
    const error = await this.heldItems.hold(copy, null);
    if (error) {
      this.toasts.error(this.languageService.translate(error));
    } else {
      this.toasts.success(
        this.languageService.translate('heldItems.taken', { item: this.names.item(itemId) }),
      );
    }
  }

  protected select(item: BagItem): void {
    this.selectedKey.set(keyOf(item));
    this.drop.set(null);
  }

  protected isSelected(item: BagItem): boolean {
    return this.selectedKey() === keyOf(item);
  }

  /** Uses a berry or a recipe, or wears a card design or a theme, and says how it went */
  protected async use(item: BagItem): Promise<void> {
    if (this.using() || item.inUse) {
      return;
    }
    this.using.set(true);
    if (item.kind === 'berry') {
      await this.useBerry(item);
    } else if (item.kind === 'recipe') {
      await this.useRecipe(item);
    } else if (item.kind === 'pickaxe') {
      await this.usePickaxe(item);
    } else {
      await this.wear(item);
    }
    this.using.set(false);
  }

  protected askDrop(item: BagItem): void {
    this.drop.set({ key: keyOf(item), units: 1 });
  }

  protected setDropUnits(units: number): void {
    this.drop.update((drop) => drop && { ...drop, units });
  }

  protected cancelDrop(): void {
    this.drop.set(null);
  }

  protected async confirmDrop(): Promise<void> {
    const dropping = this.dropping();
    if (!dropping) {
      return;
    }
    const { item, units } = dropping;
    this.drop.set(null);
    const outcome = await this.inventory.discard(item.id, units);
    if (item.kind === 'material' || item.kind === 'recipe') {
      await this.workshop.load();
    } else if (item.kind === 'berry') {
      await this.heldItems.load();
    }
    if (outcome === 'discarded') {
      this.toasts.success(
        this.languageService.translate('bag.dropped', { count: units, name: item.name }),
      );
    } else {
      this.toasts.error(
        this.languageService.translate(
          outcome === 'notEnough' ? 'bag.dropNotEnough' : 'bag.dropFailed',
        ),
      );
    }
  }

  private async useBerry({ id, name }: BagItem): Promise<void> {
    const outcome = await this.inventory.useBerry(id);
    if (outcome === 'used') {
      this.toasts.success(this.languageService.translate('bag.usedBerry', { name }));
    } else {
      this.toasts.error(
        this.languageService.translate(outcome === 'none' ? 'berry.noneLeft' : 'berry.failed'),
      );
    }
  }

  private async usePickaxe({ id, name }: BagItem): Promise<void> {
    if (await this.mine.equip(id as PickaxeId)) {
      this.toasts.success(this.languageService.translate('bag.pickaxeEquipped', { name }));
    } else {
      this.toasts.error(this.languageService.translate('mine.equipFailed'));
    }
  }

  private async useRecipe({ id }: BagItem): Promise<void> {
    const ball = ballOfRecipe(id)!;
    reportUnlock(await this.workshop.unlock(ball), ball, this.toasts, this.languageService);
  }

  private async wear({ kind, id, name }: BagItem): Promise<void> {
    // Another change is on its way, such as one from the trainer card
    if (this.trainer.saving()) {
      return;
    }
    this.trainer.dismissError();
    await this.trainer.change(kind === 'theme' ? { theme: id as ThemeId } : { cardStyle: id });
    const error = this.trainer.saveError();
    if (error) {
      this.toasts.error(this.languageService.translate(error));
    } else {
      const key = kind === 'theme' ? 'bag.themeApplied' : 'bag.cardChanged';
      this.toasts.success(this.languageService.translate(key, { name }));
    }
  }

  private group(heading: Group['heading'], items: BagItem[]): Group[] {
    return items.length ? [{ heading, items }] : [];
  }

  /** The materials of the Workshop and, after them, the recipe items */
  private materialItems(): BagItem[] {
    const materials = this.workshop.materials();
    const recipes = this.workshop.recipeItems();
    const item = (kind: PictureKind, id: string, quantity: number): BagItem => ({
      kind,
      id,
      name: workshopItemName(id, this.languageService)!,
      image: null,
      quantity,
      inUse: false,
    });
    return [
      ...MATERIALS.filter((id) => materials.has(id)).map((id) =>
        item('material', id, materials.get(id)!),
      ),
      ...RECIPES.map(({ ball }) => recipeItemId(ball))
        .filter((id) => recipes.has(id))
        .map((id) => item('recipe', id, recipes.get(id)!)),
    ];
  }

  private ballItems(): BagItem[] {
    const owned = this.inventory.balls();
    return BALLS.filter(({ name }) => (owned.get(name) ?? 0) > 0).map((ball) => ({
      kind: 'ball',
      id: ball.name,
      name: ball.label[this.language()],
      image: ballSpriteUrl(ball),
      quantity: owned.get(ball.name)!,
      inUse: false,
    }));
  }

  /** Those that work when catching, in the order of the shop, and then those only for battle */
  private berryItems(): BagItem[] {
    const units = this.inventory.berries();
    const held = this.heldItems.holders();
    const catching: BagItem[] = BERRIES.filter(
      ({ id }) => (units.get(id) ?? 0) > 0 || held.has(id),
    ).map(({ id }) => ({
      kind: 'berry',
      id,
      name: this.languageService.translate(berryNameKey(id)),
      image: berrySpriteUrl(id),
      quantity: units.get(id) ?? 0,
      inUse: false,
    }));
    const battle: BagItem[] = [...this.heldItems.owned().values()]
      .filter(({ id }) => isHeldBerry(id) && !berryOf(id))
      .map(({ id, quantity }) => ({ ...this.heldItemOf('berry', id), quantity }));
    return [...catching, ...battle];
  }

  /** The ones a Pokémon holds first */
  private objectItems(): BagItem[] {
    const items = [...this.heldItems.owned().values()]
      .filter(({ id }) => !isHeldBerry(id) && !isGlobalItem(id))
      .map(({ id }) => this.heldItemOf('object', id));
    const held = this.heldItems.holders();
    return [...items.filter(({ id }) => held.has(id)), ...items.filter(({ id }) => !held.has(id))];
  }

  private heldItemOf(kind: PictureKind, id: string): BagItem {
    const item = heldItem(id);
    return {
      kind,
      id,
      name: this.names.item(id),
      image: item && heldItemIconUrl(item),
      quantity: null,
      inUse: false,
    };
  }

  private filtered(items: BagItem[]): BagItem[] {
    return items.filter(({ id }) => {
      const item = heldItem(id);
      return item && this.fits(item);
    });
  }

  private fits(item: HeldItem): boolean {
    return this.filter() === 'all' || filterOf(item) === this.filter();
  }

  private pickaxeItems(): BagItem[] {
    const equipped = this.mine.equipped();
    return this.mine
      .pickaxes()
      .filter(({ owned }) => owned)
      .map(({ id }) => ({
        kind: 'pickaxe',
        id,
        name: this.languageService.translate(`pickaxes.${id}`),
        image: null,
        quantity: null,
        inUse: equipped === id,
      }));
  }

  /** The free designs and themes are everybody's, so there is a way back to them */
  private cardItems(): BagItem[] {
    const worn = findCardStyle(this.trainer.cardStyleId()).id;
    return [
      ...CARD_STYLES.filter(
        ({ id, price }) => price === 0 || this.inventory.owns('card-style', id),
      ),
      ...(this.shinyShop.has(SHINY_STYLE_UPGRADE) ? [SHINY_CARD_STYLE] : []),
    ].map(({ id, name }) => ({
      kind: 'card-style',
      id,
      name: name[this.language()],
      image: null,
      quantity: null,
      inUse: worn === id,
    }));
  }

  private themeItems(): BagItem[] {
    const worn = this.trainer.themeId();
    return [
      ...THEMES.filter(({ id, price }) => price === 0 || this.inventory.owns('theme', id)),
      ...(this.shinyShop.has(SHINY_STYLE_UPGRADE) ? [SHINY_THEME] : []),
    ].map(({ id, name }) => ({
      kind: 'theme',
      id,
      name: name[this.language()],
      image: null,
      quantity: null,
      inUse: worn === id,
    }));
  }
}
