import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { ThemeId } from '../models/trainer.model';
import { ItemDescriptionService, ItemTexts } from '../services/item-description.service';
import { LanguageService } from '../services/language.service';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { ItemRowComponent } from '../shared/ItemRow/item-row';
import { PokeBallComponent } from '../shared/PokeBall/poke-ball';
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
import { TrainerStore } from '../store/trainer.store';
import { CARD_STYLES, findCardStyle, THEMES } from '../Trainer/catalog/catalog';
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
type Group = { heading: 'bag.cards' | 'bag.themes' | null; items: BagItem[] };

const EMPTY_KEYS = {
  materials: 'bag.emptyMaterials',
  balls: 'bag.emptyBalls',
  berries: 'bag.emptyBerries',
  keys: 'bag.emptyKeys',
} as const;

const keyOf = ({ kind, id }: Pick<BagItem, 'kind' | 'id'>) => `${kind}:${id}`;

/**
 * The bag: everything the trainer owns, by sections. The chosen item is described beside the
 * list, under it on phones, and from there berries are used, card designs and themes worn, and
 * balls and berries thrown away. There are no crafting materials in the game yet.
 */
@Component({
  selector: 'app-bag',
  templateUrl: './bag.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    ScreenComponent,
    ItemRowComponent,
    ItemPictureComponent,
    PokeBallComponent,
    ActiveBerryComponent,
    EmptyStateComponent,
    ConfirmDialogComponent,
    QuantityStepperComponent,
  ],
})
export class BagComponent {
  protected readonly inventory = inject(InventoryStore);
  private readonly trainer = inject(TrainerStore);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly descriptions = inject(ItemDescriptionService);
  private readonly language = this.languageService.language;

  protected readonly icons = BAG_ICONS;
  protected readonly sections: readonly BagSection[] = ['materials', 'balls', 'berries', 'keys'];
  protected readonly section = signal<BagSection>('materials');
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
      case 'keys':
        return [
          ...this.group('bag.cards', this.cardItems()),
          ...this.group('bag.themes', this.themeItems()),
        ];
      default:
        return [];
    }
  });

  /** Balls and berries are only known once the server answers */
  protected readonly loading = computed(
    () => !this.inventory.loaded() && ['balls', 'berries'].includes(this.section()),
  );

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
    return item && (item.kind === 'ball' || item.kind === 'berry') ? item.id : null;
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
      case 'card-style':
      case 'theme':
        return [this.languageService.translate('bag.keyNote')];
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
  }

  protected sectionKey(section: BagSection) {
    return `bag.${section}` as const;
  }

  protected open(section: BagSection): void {
    this.section.set(section);
    this.selectedKey.set(null);
    this.drop.set(null);
  }

  protected select(item: BagItem): void {
    this.selectedKey.set(keyOf(item));
    this.drop.set(null);
  }

  protected isSelected(item: BagItem): boolean {
    return this.selectedKey() === keyOf(item);
  }

  /** Uses a berry, or wears a card design or a theme, and says how it went */
  protected async use(item: BagItem): Promise<void> {
    if (this.using() || item.inUse) {
      return;
    }
    this.using.set(true);
    if (item.kind === 'berry') {
      await this.useBerry(item);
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
