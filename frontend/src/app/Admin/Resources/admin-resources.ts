import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { TranslationKey } from '../../i18n/translations';
import { BALLS, ballSpriteUrl } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { AdminChangeResult, AdminOperation, AdminUser } from '../../models/admin.model';
import { roleOf } from '../../models/auth.model';
import { ITEM_MAX } from '../../models/inventory.model';
import { POKEDOLLARS_MAX, SHINY_TOKENS_MAX } from '../../models/wallet.model';
import { AdminService } from '../../services/admin.service';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { CardComponent } from '../../shared/Card/card.component';
import { ConfirmDialogComponent } from '../../shared/ConfirmDialog/confirm-dialog';
import { PreviewSlotComponent } from '../../shared/PreviewSlot/preview-slot';
import { SearchSelectComponent, SelectOption } from '../../shared/SearchSelect/search-select';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { berryNameKey } from '../../shared/Wallet/ActiveBerry/active-berry';
import { BERRIES, berrySpriteUrl } from '../../shared/Wallet/berries';
import { AdminStore, ConfirmationCancelledError } from '../../store/admin.store';
import { AuthStore } from '../../store/auth.store';
import { CaptureStore } from '../../store/capture.store';
import { InventoryStore } from '../../store/inventory.store';
import { PokemonStore } from '../../store/pokemon.store';
import { WalletStore } from '../../store/wallet.store';
import { WorkshopStore } from '../../store/workshop.store';
import { shinySpriteUrl, spriteUrl } from '../../transformer/pokemon.transformer';
import {
  MATERIALS,
  RECIPES,
  recipeItemId,
  workshopItemImage,
  workshopItemName,
} from '../../Workshop/workshop-items';

/** What can be given or taken: an item of a kind, chosen next, or one of the currencies */
export type ResourceKind = 'ball' | 'berry' | 'material' | 'recipe' | 'pokedollars' | 'shinyTokens';

/** The kinds that need an item chosen */
type ItemKind = 'ball' | 'berry' | 'material' | 'recipe';

const CHOOSE_KEYS: Record<ItemKind, TranslationKey> = {
  ball: 'adminResources.chooseBall',
  berry: 'adminResources.chooseBerry',
  material: 'adminResources.chooseMaterial',
  recipe: 'adminResources.chooseRecipe',
};

/** The most of each that can be given or taken at once, which is also the most an account has */
export const RESOURCE_MAX: Record<ResourceKind, number> = {
  ball: ITEM_MAX,
  berry: ITEM_MAX,
  material: ITEM_MAX,
  recipe: ITEM_MAX,
  pokedollars: POKEDOLLARS_MAX,
  shinyTokens: SHINY_TOKENS_MAX,
};

/** Accounts asked for in each request of the selector */
const ACCOUNTS_PAGE = 50;

/** What waits for the confirmation modal */
type Confirming = 'lockAll' | 'reset';

const KIND_KEYS: Record<ResourceKind, TranslationKey> = {
  ball: 'adminResources.balls',
  berry: 'adminResources.berries',
  material: 'adminResources.materials',
  recipe: 'adminResources.recipes',
  pokedollars: 'adminResources.pokedollars',
  shinyTokens: 'adminResources.shinyTokens',
};

/**
 * Gives and takes balls, berries, Workshop materials and recipes, and money, adds Pokémon to a Box, and on the admin's own account
 * turns «always shiny» on and unlocks or locks everything. Another ADMIN cannot be chosen.
 */
@Component({
  selector: 'app-admin-resources',
  templateUrl: './admin-resources.html',
  // Half a rem between the cards
  host: { class: 'flex flex-col gap-2' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    TranslatePipe,
    SearchSelectComponent,
    PreviewSlotComponent,
    ConfirmDialogComponent,
  ],
})
export class AdminResourcesComponent {
  private readonly adminStore = inject(AdminStore);
  private readonly service = inject(AdminService);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly session = inject(SessionStorageService);
  private readonly authStore = inject(AuthStore);
  private readonly walletStore = inject(WalletStore);
  private readonly inventoryStore = inject(InventoryStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly workshopStore = inject(WorkshopStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly language = this.languageService.language;

  /** Every section of the inventory, one below the other: the wallet first */
  protected readonly kinds: readonly ResourceKind[] = [
    'pokedollars',
    'shinyTokens',
    'ball',
    'berry',
    'material',
    'recipe',
  ];
  protected readonly chooseKeys = CHOOSE_KEYS;
  protected readonly resourceMax = RESOURCE_MAX;
  protected readonly kindKeys = KIND_KEYS;

  private readonly own = computed((): AdminUser | null => {
    const user = this.authStore.user();
    return user ? { id: user.id, username: user.username, role: roleOf(user) } : null;
  });
  /** Other accounts the panel may manage: USER and TESTER */
  protected readonly accounts = signal<readonly AdminUser[]>([]);
  protected readonly accountsFailed = signal(false);
  protected readonly targetId = signal<number | null>(null);
  protected readonly target = computed((): AdminUser | null => {
    const id = this.targetId() ?? this.own()?.id;
    const own = this.own();
    return own?.id === id ? own : (this.accounts().find((user) => user.id === id) ?? null);
  });
  protected readonly isOwn = computed(() => {
    const target = this.target();
    return target !== null && target.id === this.own()?.id;
  });
  protected readonly accountOptions = computed((): SelectOption[] => {
    const own = this.own();
    const others = this.accounts().filter((user) => user.id !== own?.id);
    return [
      ...(own
        ? [{ id: String(own.id), label: this.translate('adminUsers.you', { name: own.username }) }]
        : []),
      ...others.map((user) => ({ id: String(user.id), label: user.username })),
    ];
  });

  /** The item chosen in each section that needs one */
  protected readonly itemIds = signal<Record<ItemKind, string | null>>({
    ball: null,
    berry: null,
    material: null,
    recipe: null,
  });
  /** The quantity typed in each section */
  protected readonly quantities = signal<Record<ResourceKind, number>>({
    ball: 1,
    berry: 1,
    material: 1,
    recipe: 1,
    pokedollars: 1,
    shinyTokens: 1,
  });
  protected readonly itemOptions = computed((): Record<ItemKind, SelectOption[]> => {
    const language = this.language();
    return {
      ball: BALLS.map((ball) => ({ id: ball.name, label: ball.label[language] })),
      berry: BERRIES.map(({ id }) => ({ id, label: this.translate(berryNameKey(id)) })),
      material: MATERIALS.map((id) => ({ id, label: this.itemName(id) })),
      recipe: RECIPES.map(({ ball }) => {
        const id = recipeItemId(ball);
        return { id, label: this.itemName(id) };
      }),
    };
  });

  protected isItem(kind: ResourceKind): kind is ItemKind {
    return kind in CHOOSE_KEYS;
  }

  protected itemImage(kind: ItemKind): string | null {
    const id = this.itemIds()[kind];
    if (!id) {
      return null;
    }
    if (kind === 'material' || kind === 'recipe') {
      return workshopItemImage(id);
    }
    const ball = BALLS.find(({ name }) => name === id);
    return ball ? ballSpriteUrl(ball) : berrySpriteUrl(id);
  }

  protected canChange(kind: ResourceKind): boolean {
    const quantity = this.quantities()[kind];
    return (
      this.target() !== null &&
      !this.sending() &&
      (!this.isItem(kind) || this.itemIds()[kind] !== null) &&
      Number.isInteger(quantity) &&
      quantity >= 1 &&
      quantity <= RESOURCE_MAX[kind]
    );
  }

  protected readonly pokemonOptions = computed((): SelectOption[] =>
    this.pokemonStore.pokemons().map((pokemon) => ({
      id: String(pokemon.id),
      label: `#${String(pokemon.id).padStart(3, '0')} ${pokemon.displayName}`,
    })),
  );
  protected readonly pokemonId = signal<number | null>(null);
  protected readonly shiny = signal(false);
  protected readonly pokemonImage = computed(() => {
    const id = this.pokemonId();
    return id === null ? null : this.shiny() ? shinySpriteUrl(id) : spriteUrl(id);
  });

  protected readonly alwaysShiny = computed(() => this.session.user()?.alwaysShiny === true);
  protected readonly sending = signal(false);
  protected readonly confirming = signal<Confirming | null>(null);

  constructor() {
    const wanted = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('user'));
    if (Number.isInteger(wanted) && wanted > 0) {
      this.targetId.set(wanted);
    }
    void this.loadAccounts();
  }

  protected chooseAccount(option: SelectOption): void {
    this.targetId.set(Number(option.id));
  }

  protected chooseItem(kind: ItemKind, option: SelectOption): void {
    this.itemIds.update((ids) => ({ ...ids, [kind]: option.id }));
  }

  /** A typed quantity stays between 1 and the most of its kind */
  protected typeQuantity(kind: ResourceKind, event: Event): void {
    const field = event.target as HTMLInputElement;
    const typed = Number.parseInt(field.value, 10);
    const units = Number.isNaN(typed) ? 1 : Math.min(RESOURCE_MAX[kind], Math.max(1, typed));
    field.value = String(units);
    this.quantities.update((quantities) => ({ ...quantities, [kind]: units }));
  }

  protected choosePokemon(option: SelectOption): void {
    this.pokemonId.set(Number(option.id));
  }

  protected toggleShiny(event: Event): void {
    this.shiny.set((event.target as HTMLInputElement).checked);
  }

  protected async change(kind: ResourceKind, operation: AdminOperation): Promise<void> {
    const target = this.target();
    const itemId = this.isItem(kind) ? this.itemIds()[kind] : null;
    if (!target || !this.canChange(kind)) {
      return;
    }
    const quantity = this.quantities()[kind];
    const name = this.resourceName(kind, itemId);
    const result = await this.send(
      () =>
        this.isItem(kind)
          ? this.service.changeItem(target.id, { itemId: itemId!, quantity, operation })
          : this.service.changeMoney(target.id, { currency: kind, quantity, operation }),
      target,
    );
    if (result) {
      this.report(operation, quantity, name, target, result);
    }
  }

  protected async addPokemon(): Promise<void> {
    const target = this.target();
    const pokemonId = this.pokemonId();
    if (!target || pokemonId === null || this.sending()) {
      return;
    }
    const shiny = this.shiny();
    const label = this.pokemonOptions().find(({ id }) => id === String(pokemonId))?.label;
    const pokemon = `${label ?? `#${pokemonId}`}${shiny ? ' ✨' : ''}`;
    const done = await this.send(
      () => this.service.addPokemon(target.id, { pokemonId, shiny }),
      target,
      (error) =>
        error instanceof HttpErrorResponse && error.status === 409 && !isTargetAdmin(error)
          ? this.translate('adminResources.legendaryOwned', { name: target.username, pokemon })
          : null,
    );
    if (done) {
      this.toasts.success(
        this.translate('adminResources.pokemonAdded', { name: target.username, pokemon }),
      );
    }
  }

  protected async toggleAlwaysShiny(event: Event): Promise<void> {
    const checkbox = event.target as HTMLInputElement;
    const enabled = checkbox.checked;
    const own = this.own();
    if (!own) {
      return;
    }
    const done = await this.send(() => this.service.setAlwaysShiny(enabled), own);
    const token = this.session.token();
    const user = this.session.user();
    if (!done || !token || !user) {
      checkbox.checked = !enabled;
      return;
    }
    this.session.save({ token, user: { ...user, alwaysShiny: enabled } });
    this.toasts.success(
      this.translate(enabled ? 'adminResources.alwaysShinyOn' : 'adminResources.alwaysShinyOff'),
    );
  }

  protected async unlockAll(): Promise<void> {
    const own = this.own();
    if (own && (await this.send(() => this.service.unlockAll(), own))) {
      this.toasts.success(this.translate('adminResources.unlocked'));
    }
  }

  protected ask(action: Confirming): void {
    this.confirming.set(action);
  }

  protected cancelConfirm(): void {
    this.confirming.set(null);
  }

  /** The modal said yes: locks the own account, or resets the other one */
  protected async confirmed(): Promise<void> {
    const action = this.confirming();
    const target = this.target();
    this.confirming.set(null);
    if (!target) {
      return;
    }
    if (action === 'lockAll') {
      if (await this.send(() => this.service.lockAll(), target)) {
        this.toasts.success(this.translate('adminResources.locked'));
      }
    } else if (await this.send(() => this.service.reset(target.id), target)) {
      this.toasts.success(this.translate('adminResources.resetDone', { name: target.username }));
    }
  }

  /** Name of the target, for the reset modal */
  protected targetName(): string {
    return this.target()?.username ?? '';
  }

  /**
   * Sends a change and, on the admin's own account, asks again for what it changed. A refusal is
   * told in a red notice; `explain` may word it.
   */
  private async send<T>(
    request: () => Observable<T>,
    target: AdminUser,
    explain: (error: unknown) => string | null = () => null,
  ): Promise<{ value: T } | null> {
    this.sending.set(true);
    try {
      const value = await this.adminStore.run(request);
      if (target.id === this.own()?.id) {
        this.reloadOwn();
      }
      return { value };
    } catch (error) {
      if (!(error instanceof ConfirmationCancelledError)) {
        this.toasts.error(
          explain(error) ?? this.translate(changeErrorKey(error), { name: target.username }),
        );
      }
      return null;
    } finally {
      this.sending.set(false);
    }
  }

  /** What changed on the own account shows at once in the rest of the app */
  private reloadOwn(): void {
    void this.walletStore.load();
    void this.inventoryStore.load();
    void this.authStore.refresh();
    this.captureStore.reload();
    void this.workshopStore.load();
  }

  private report(
    operation: AdminOperation,
    quantity: number,
    item: string,
    target: AdminUser,
    { value }: { value: AdminChangeResult },
  ): void {
    const params = {
      name: target.username,
      item,
      applied: value.applied,
      quantity,
      total: value.total,
      max: value.max,
    };
    if (operation === 'remove') {
      if (value.applied === 0) {
        this.toasts.error(this.translate('adminResources.noneToRemove', params));
      } else {
        this.toasts.success(this.translate('adminResources.removed', params));
      }
    } else if (value.applied === 0) {
      this.toasts.error(this.translate('adminResources.atMax', params));
    } else if (value.applied < quantity) {
      this.toasts.success(this.translate('adminResources.givenCapped', params));
    } else {
      this.toasts.success(this.translate('adminResources.given', params));
    }
  }

  private resourceName(kind: ResourceKind, itemId: string | null): string {
    if (kind === 'ball') {
      return BALLS.find(({ name }) => name === itemId)?.label[this.language()] ?? itemId ?? '';
    }
    if (kind === 'berry') {
      return itemId ? this.translate(berryNameKey(itemId)) : '';
    }
    if (kind === 'material' || kind === 'recipe') {
      return itemId ? this.itemName(itemId) : '';
    }
    return this.translate(KIND_KEYS[kind]);
  }

  private itemName(id: string): string {
    return workshopItemName(id, this.languageService) ?? id;
  }

  /** Every account but the other admins, page after page */
  private async loadAccounts(): Promise<void> {
    this.accountsFailed.set(false);
    const found: AdminUser[] = [];
    try {
      for (;;) {
        const page = await this.adminStore.run(() =>
          this.service.users('', found.length, ACCOUNTS_PAGE),
        );
        found.push(...page.users);
        if (!page.users.length || found.length >= page.total) {
          break;
        }
      }
    } catch (error) {
      if (!(error instanceof ConfirmationCancelledError)) {
        this.accountsFailed.set(true);
      }
    }
    this.accounts.set(found.filter((user) => user.role !== 'ADMIN'));
  }

  protected retryAccounts(): void {
    void this.loadAccounts();
  }

  private translate(key: TranslationKey, params: Record<string, string | number> = {}): string {
    return this.languageService.translate(key, params);
  }
}

function isTargetAdmin(error: HttpErrorResponse): boolean {
  return (error.error as { code?: string } | null)?.code === 'TARGET_IS_ADMIN';
}

function changeErrorKey(error: unknown): TranslationKey {
  if (error instanceof HttpErrorResponse && error.status === 409 && isTargetAdmin(error)) {
    return 'adminUsers.targetIsAdmin';
  }
  if (error instanceof HttpErrorResponse && error.status === 404) {
    return 'adminUsers.notFound';
  }
  return 'adminResources.failed';
}
