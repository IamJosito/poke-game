import { IconComponent } from '../shared/Icon/icon';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { ThemeId } from '../models/trainer.model';
import { AuthStore } from '../store/auth.store';
import { TranslationKey } from '../i18n/translations';
import { PickaxeId } from '../models/mine.model';
import { ItemDescriptionService, ItemTexts } from '../services/item-description.service';
import { LanguageService } from '../services/language.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { ItemRowComponent } from '../shared/ItemRow/item-row';
import { SECTION_LINE_PATHS } from '../shared/section-line-paths';
import { QuantityStepperComponent } from '../shared/QuantityStepper/quantity-stepper';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import {
  ActiveBerryComponent,
  berryEffectText,
  berryNameKey,
} from '../shared/Wallet/ActiveBerry/active-berry';
import { BERRIES, berryOf, berrySpriteUrl } from '../shared/Wallet/berries';
import { InventoryStore } from '../store/inventory.store';
import { MineStore } from '../store/mine.store';
import { TrainerStore } from '../store/trainer.store';
import { WorkshopStore } from '../store/workshop.store';
import { CARD_STYLES, findCardStyle, THEMES } from '../Trainer/catalog/catalog';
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
import { WorkshopSheetComponent } from '../Workshop/WorkshopSheet/workshop-sheet';
import { BAG_ICONS } from './bag-icons';
import { ItemPictureComponent, PictureKind } from './ItemPicture/item-picture';

export type BagSection = 'materials' | 'balls' | 'berries' | 'keys';

/** One row of the bag, ready to show */
export type BagItem = {
  kind: PictureKind;
  id: string;
  name: string;
  image: string | null;
  /** `null` for card designs and themes, which are had only once */
  quantity: number | null;
  inUse: boolean;
};

/** A part of the list, with a heading in the section of cards and themes */
type Group = { heading: 'bag.pickaxes' | 'bag.cards' | 'bag.themes' | null; items: BagItem[] };

const EMPTY_KEYS = {
  materials: 'bag.emptyMaterials',
  balls: 'bag.emptyBalls',
  berries: 'bag.emptyBerries',
  keys: 'bag.emptyKeys',
} as const;

const keyOf = ({ kind, id }: Pick<BagItem, 'kind' | 'id'>) => `${kind}:${id}`;

/**
 * The bag: everything the trainer owns, by sections. The chosen item is described beside the
 * list, in a card from the bottom on phones, and from there berries are used, card designs and themes worn, and
 * balls, berries, materials and recipes thrown away. Recipes are used here or in the Workshop.
 */
@Component({
  selector: 'app-bag',
  templateUrl: './bag.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    ScreenComponent,
    ItemRowComponent,
    ItemPictureComponent,
    ActiveBerryComponent,
    ConfirmDialogComponent,
    QuantityStepperComponent,
    WorkshopSheetComponent,
  ],
})
export class BagComponent {
  protected readonly inventory = inject(InventoryStore);
  private readonly trainer = inject(TrainerStore);
  private readonly workshop = inject(WorkshopStore);
  private readonly mine = inject(MineStore);
  private readonly authStore = inject(AuthStore);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly descriptions = inject(ItemDescriptionService);
  private readonly language = this.languageService.language;

  protected readonly icons = BAG_ICONS;
  protected readonly linePaths = SECTION_LINE_PATHS;
  protected readonly sections: readonly BagSection[] = ['materials', 'balls', 'berries', 'keys'];
  protected readonly section = signal<BagSection>('materials');
  private readonly selectedKey = signal<string | null>(null);
  private readonly phoneScreen = inject(PHONE_SCREEN);
  /** Whether the chosen item is described in a card from the bottom */
  protected readonly onPhone = signal(false);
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

  /** What is counted is shown as cards; card designs and themes, as rows */
  protected readonly asCards = computed(() => this.section() !== 'keys');

  /** Balls, berries and materials are only known once the server answers; visitors have none */
  protected readonly loading = computed(() => {
    if (this.section() === 'materials') {
      return this.authStore.isLoggedIn() && !this.workshop.loaded() && !this.workshop.failed();
    }
    return !this.inventory.loaded() && ['balls', 'berries'].includes(this.section());
  });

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
    const fromApi = item && (item.kind === 'ball' || item.kind === 'berry' || isApricorn(item.id));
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
      case 'berry': {
        const effect = berryEffectText(berryOf(item.id)!, this.languageService);
        return this.inventory.activeBerry()
          ? [effect, this.languageService.translate('berry.replaces')]
          : [effect];
      }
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
    this.inventory.show();
    this.workshop.show();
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

  protected select(item: BagItem): void {
    this.onPhone.set(this.phoneScreen());
    this.selectedKey.set(keyOf(item));
    this.drop.set(null);
  }

  protected deselect(): void {
    this.selectedKey.set(null);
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

  private berryItems(): BagItem[] {
    const owned = this.inventory.berries();
    return BERRIES.filter(({ id }) => (owned.get(id) ?? 0) > 0).map(({ id }) => ({
      kind: 'berry',
      id,
      name: this.languageService.translate(berryNameKey(id)),
      image: berrySpriteUrl(id),
      quantity: owned.get(id)!,
      inUse: false,
    }));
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
    return CARD_STYLES.filter(
      ({ id, price }) => price === 0 || this.inventory.owns('card-style', id),
    ).map(({ id, name }) => ({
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
    return THEMES.filter(({ id, price }) => price === 0 || this.inventory.owns('theme', id)).map(
      ({ id, name }) => ({
        kind: 'theme',
        id,
        name: name[this.language()],
        image: null,
        quantity: null,
        inUse: worn === id,
      }),
    );
  }
}
