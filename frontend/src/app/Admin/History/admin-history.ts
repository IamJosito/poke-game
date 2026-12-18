import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { AdminHistoryEntry, AdminHistoryFilter, AdminResource } from '../../models/admin.model';
import { AdminService } from '../../services/admin.service';
import { LanguageService } from '../../services/language.service';
import { CardComponent } from '../../shared/Card/card.component';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { priceItemView, resourceView } from '../../shared/resources/resource-view';
import { AdminStore, ConfirmationCancelledError } from '../../store/admin.store';
import { PokemonStore } from '../../store/pokemon.store';
import { SEARCH_DELAY_MS } from '../Users/admin-users';

/** What each change of the history says */
const ACTION_KEYS: Record<Exclude<AdminHistoryEntry['action'], 'PRICE_CHANGED'>, TranslationKey> = {
  ROLE_CHANGED: 'adminHistory.roleChanged',
  ITEM_GIVEN: 'adminHistory.itemGiven',
  ITEM_REMOVED: 'adminHistory.itemRemoved',
  MONEY_GIVEN: 'adminHistory.moneyGiven',
  MONEY_REMOVED: 'adminHistory.moneyRemoved',
  POKEMON_ADDED: 'adminHistory.pokemonAdded',
  ALWAYS_SHINY_CHANGED: 'adminHistory.alwaysShinyChanged',
  UNLOCKED_ALL: 'adminHistory.unlockedAll',
  RESET_ALL: 'adminHistory.resetAll',
  BATCH_GIVEN: 'adminHistory.batchGiven',
  BATCH_REMOVED: 'adminHistory.batchRemoved',
};

/** Which admin changed what and to whom, the newest first, filtered by their names */
@Component({
  selector: 'app-admin-history',
  templateUrl: './admin-history.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardComponent, TranslatePipe],
  // Fills the screen, so the list scrolls inside its card instead of the page
  host: { class: 'flex min-h-0 flex-1 flex-col' },
})
export class AdminHistoryComponent {
  private readonly adminStore = inject(AdminStore);
  private readonly service = inject(AdminService);
  private readonly languageService = inject(LanguageService);
  private readonly pokemonStore = inject(PokemonStore);
  protected readonly language = this.languageService.language;

  protected readonly entries = signal<readonly AdminHistoryEntry[]>([]);
  protected readonly nextBefore = signal<string | number | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);

  private filter: AdminHistoryFilter = { admin: '', target: '' };
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Only the answer to the last search is shown */
  private request = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    void this.load(false);
  }

  protected search(field: keyof AdminHistoryFilter, event: Event): void {
    this.filter = { ...this.filter, [field]: (event.target as HTMLInputElement).value.trim() };
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(false), SEARCH_DELAY_MS);
  }

  protected loadMore(): void {
    void this.load(true);
  }

  protected retry(): void {
    void this.load(this.entries().length > 0);
  }

  /** The sentence of a change, already translated */
  protected describe(entry: AdminHistoryEntry): string {
    if (entry.action === 'PRICE_CHANGED') {
      return this.describePrice(entry);
    }
    return this.languageService.translate(ACTION_KEYS[entry.action], {
      admin: entry.adminName,
      target: entry.targetName ?? '',
      quantity: entry.quantity ?? 0,
      item: this.itemName(entry.itemId ?? ''),
      currency: entry.currency
        ? this.languageService.translate(
            entry.currency === 'pokedollars'
              ? 'adminResources.pokedollars'
              : 'adminResources.shinyTokens',
          )
        : '',
      pokemon: this.pokemonName(entry.pokemonId ?? 0, entry.level) + (entry.shiny ? ' ✨' : ''),
      role: entry.role ?? '',
      resources: this.resourceList(entry.resources ?? []),
      state: this.languageService.translate(
        entry.enabled ? 'adminHistory.enabled' : 'adminHistory.disabled',
      ),
    });
  }

  /** A price change is done to no account, and may have had no price before */
  private describePrice(entry: AdminHistoryEntry): string {
    const { adminName, kind, itemId, priceType, from, to } = entry;
    const key = from === null ? 'adminHistory.priceSet' : 'adminHistory.priceChanged';
    return this.languageService.translate(key, {
      admin: adminName,
      type: this.languageService.translate(
        priceType === 'buy' ? 'adminHistory.buyPrice' : 'adminHistory.sellPrice',
      ),
      item: priceItemView(kind!, itemId!, this.languageService).name,
      from: from ?? 0,
      to: to!,
    });
  }

  /** Date and time of a change, as the language writes them */
  protected when(createdAt: string): string {
    return new Intl.DateTimeFormat(this.language(), {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(createdAt));
  }

  /** Everything of a batch, as "10 Poké Ball, 3 Ivysaur ✨" */
  private resourceList(resources: readonly AdminResource[]): string {
    return resources
      .map((resource) => {
        const view = resourceView(resource, this.languageService, this.pokemonStore.pokemons());
        return view && `${resource.quantity} ${view.name}${view.shiny ? ' ✨' : ''}`;
      })
      .filter(Boolean)
      .join(', ');
  }

  private itemName(id: string): string {
    return resourceView({ itemId: id }, this.languageService, [])?.name ?? id;
  }

  private pokemonName(id: number, level?: number | null): string {
    const view = resourceView(
      { pokemonId: id, level },
      this.languageService,
      this.pokemonStore.pokemons(),
    );
    return view?.name ?? '';
  }

  private async load(more: boolean): Promise<void> {
    const request = ++this.request;
    const before = more ? this.nextBefore() : null;
    this.loading.set(true);
    this.failed.set(false);
    try {
      const page = await this.adminStore.run(() => this.service.history(this.filter, before));
      if (request !== this.request) {
        return;
      }
      this.entries.update((entries) => (more ? [...entries, ...page.entries] : page.entries));
      this.nextBefore.set(page.nextBefore ?? null);
    } catch (error) {
      if (request === this.request && !(error instanceof ConfirmationCancelledError)) {
        this.failed.set(true);
      }
    } finally {
      if (request === this.request) {
        this.loading.set(false);
      }
    }
  }
}
