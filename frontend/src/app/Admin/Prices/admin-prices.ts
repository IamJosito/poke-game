import { NgOptimizedImage } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { ItemPrice, PriceKind, PriceType } from '../../models/price.model';
import { LanguageService } from '../../services/language.service';
import { PriceService } from '../../services/price.service';
import { FilterChipsComponent, FilterOption } from '../../shared/FilterChips/filter-chips';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';
import { HeldItemIconComponent } from '../../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../../shared/HeldItems/held-item-names';
import { PickaxeIconComponent } from '../../shared/PickaxeIcon/pickaxe-icon';
import { priceItemView } from '../../shared/resources/resource-view';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { berryOf } from '../../shared/Wallet/berries';
import { AdminStore, ConfirmationCancelledError } from '../../store/admin.store';
import { CardThumbnailComponent } from '../../Trainer/TrainerCard/designs/card-thumbnail';
import { TrainerCardDataService } from '../../Trainer/TrainerCard/trainer-card-data';

/** The most a price can be */
export const MAX_PRICE = 999_999;

/** A purchase has to cost something; selling for nothing is allowed */
const MIN_PRICE: Record<PriceType, number> = { buy: 1, sell: 0 };

const KINDS: readonly PriceKind[] = [
  'ball',
  'berry',
  'item',
  'held-item',
  'material',
  'recipe',
  'card-style',
  'trainer-sprite',
  'theme',
  'pickaxe',
  'training',
  'soundStyle',
];

/** What a repeated rare item pays, as it has no price */
export const RARE_DUPLICATE = 10_000;

/** What an item to hold the trainer already has pays when it comes again; the server pays it */
export function duplicatePay(price: number | null): number {
  return price === null ? RARE_DUPLICATE : Math.floor(price / 2);
}

const ERROR_KEYS: Record<string, TranslationKey> = {
  INVALID_PRICE: 'adminPrices.invalid',
  NOT_SOLD: 'adminPrices.notForSale',
  ITEM_NOT_FOUND: 'adminPrices.notFound',
};

/** Without accents nor capitals, so a search finds "Poké Ball" as "poke" */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

const keyOf = ({ kind, id }: Pick<ItemPrice, 'kind' | 'id'>) => `${kind}:${id}`;

/** What everything costs and what is paid for it, changed one price at a time */
@Component({
  selector: 'app-admin-prices',
  templateUrl: './admin-prices.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Fills the screen, so the prices scroll under the search and its filters
  host: { class: 'flex h-full min-h-0 flex-col gap-[14px]' },
  imports: [
    TranslatePipe,
    NgOptimizedImage,
    FilterChipsComponent,
    CardThumbnailComponent,
    PickaxeIconComponent,
    HeldItemIconComponent,
    AmountPipe,
  ],
})
export class AdminPricesComponent {
  private readonly adminStore = inject(AdminStore);
  private readonly service = inject(PriceService);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  protected readonly names = inject(HeldItemNames);
  protected readonly cardData = inject(TrainerCardDataService).data;

  protected readonly types: readonly PriceType[] = ['buy', 'sell'];
  protected readonly min = MIN_PRICE;
  protected readonly max = MAX_PRICE;

  private readonly items = signal<readonly ItemPrice[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly query = signal('');
  protected readonly kind = signal<string>('all');
  /** What is written and not saved yet, by `kind:id:type` */
  private readonly drafts = signal<Readonly<Record<string, string>>>({});
  protected readonly errors = signal<Readonly<Record<string, TranslationKey>>>({});
  protected readonly saving = signal<ReadonlySet<string>>(new Set());

  protected readonly filters = computed((): FilterOption[] =>
    (['all', ...KINDS] as const).map((id) => ({
      id,
      label: this.translate(`adminPrices.${id}`),
    })),
  );

  private readonly cards = computed(() =>
    this.items().map((item) => ({
      ...item,
      key: keyOf(item),
      view: priceItemView(item.kind, item.id, this.languageService),
      // The new berries only work in battle, and are drawn as the items to hold
      held: item.kind === 'held-item' || (item.kind === 'berry' && !berryOf(item.id)),
      duplicate: item.kind === 'held-item' ? duplicatePay(item.buy) : null,
    })),
  );

  protected readonly shown = computed(() => {
    const kind = this.kind();
    const query = plain(this.query());
    return this.cards().filter(
      (card) => (kind === 'all' || card.kind === kind) && plain(card.view.name).includes(query),
    );
  });

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.failed.set(false);
    try {
      const { items } = await this.adminStore.run(() => this.service.all());
      this.items.set(items);
    } catch (error) {
      if (!(error instanceof ConfirmationCancelledError)) {
        this.failed.set(true);
      }
    } finally {
      this.loading.set(false);
    }
  }

  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected typeKey(type: PriceType) {
    return `adminPrices.${type}` as const;
  }

  /** What the field of a price shows: what is being written, or the price now */
  protected value(item: ItemPrice, type: PriceType): string {
    return this.drafts()[`${keyOf(item)}:${type}`] ?? String(item[type]);
  }

  protected unchanged(item: ItemPrice, type: PriceType): boolean {
    return this.value(item, type) === String(item[type]);
  }

  protected edit(item: ItemPrice, type: PriceType, event: Event): void {
    const field = `${keyOf(item)}:${type}`;
    const text = (event.target as HTMLInputElement).value;
    this.drafts.update((drafts) => ({ ...drafts, [field]: text }));
    this.setError(field, null);
  }

  protected async save(
    event: Event,
    item: ItemPrice & { view: { name: string } },
    type: PriceType,
  ): Promise<void> {
    event.preventDefault();
    const field = `${keyOf(item)}:${type}`;
    if (this.saving().has(field) || this.unchanged(item, type)) {
      return;
    }
    const text = this.value(item, type).trim();
    const price = Number(text);
    if (!text || !Number.isInteger(price) || price < MIN_PRICE[type] || price > MAX_PRICE) {
      this.setError(field, 'adminPrices.invalid');
      return;
    }
    this.setSaving(field, true);
    this.setError(field, null);
    try {
      const saved = await this.adminStore.run(() =>
        this.service.change(item.kind, item.id, type, price),
      );
      this.items.update((items) =>
        items.map((other) => (keyOf(other) === keyOf(saved) ? saved : other)),
      );
      this.drafts.update(({ [field]: _, ...drafts }) => drafts);
      this.toasts.success(this.translate('adminPrices.saved', { name: item.view.name }));
    } catch (error) {
      if (!(error instanceof ConfirmationCancelledError)) {
        const code = error instanceof HttpErrorResponse ? error.error?.code : null;
        this.setError(field, ERROR_KEYS[code] ?? 'adminPrices.failed');
      }
    } finally {
      this.setSaving(field, false);
    }
  }

  private setError(field: string, key: TranslationKey | null): void {
    this.errors.update(({ [field]: _, ...errors }) => (key ? { ...errors, [field]: key } : errors));
  }

  private setSaving(field: string, saving: boolean): void {
    this.saving.update((fields) => {
      const next = new Set(fields);
      if (saving) {
        next.add(field);
      } else {
        next.delete(field);
      }
      return next;
    });
  }

  private translate(key: TranslationKey, params: Record<string, string | number> = {}): string {
    return this.languageService.translate(key, params);
  }
}
