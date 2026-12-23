import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { TranslationKey } from '../../i18n/translations';
import {
  AdminBatchResult,
  AdminOperation,
  AdminResource,
  AdminSentBatch,
  AdminUser,
  BatchSetDraft,
} from '../../models/admin.model';
import { roleOf } from '../../models/auth.model';
import { AdminService } from '../../services/admin.service';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { ConfirmDialogComponent } from '../../shared/ConfirmDialog/confirm-dialog';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { ResourcePickerComponent } from '../../shared/ResourcePicker/resource-picker';
import { BatchLinesComponent } from '../../shared/BatchLines/batch-lines';
import { DEFAULT_SET_ICON } from '../../shared/IconPicker/icon-source';
import {
  mergeResources,
  pokemonCount,
  resourceView,
  withoutLevels,
} from '../../shared/resources/resource-view';
import { SetModalComponent } from '../../shared/SetModal/set-modal';
import { SearchSelectComponent, SelectOption } from '../../shared/SearchSelect/search-select';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';
import { AdminStore, ConfirmationCancelledError } from '../../store/admin.store';
import { AuthStore } from '../../store/auth.store';
import { PokemonStore } from '../../store/pokemon.store';
import { injectReloadOwnAccount, setErrorKey, shortList } from '../admin-account';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';

/** The most Pokémon copies the API takes in one batch */
export const MAX_BATCH_POKEMON = 2000;

const MODE_KEYS: Record<AdminOperation, TranslationKey> = {
  give: 'adminResources.give',
  remove: 'adminResources.remove',
};

/** Accounts asked for in each request of the selector */
const ACCOUNTS_PAGE = 50;

/** What waits for the confirmation modal */
type Confirming = 'lockAll' | 'reset';

/**
 * Gives or takes a batch of resources at once: balls, berries, items to hold, Workshop materials and recipes,
 * money and Pokémon. On the admin's own account it also turns «always shiny» on and unlocks or
 * locks everything. Another ADMIN cannot be chosen.
 */
@Component({
  selector: 'app-admin-resources',
  templateUrl: './admin-resources.html',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    AmountPipe,
    SearchSelectComponent,
    ResourcePickerComponent,
    ConfirmDialogComponent,
    BatchLinesComponent,
    SetModalComponent,
    PgIconComponent,
  ],
})
export class AdminResourcesComponent {
  private readonly adminStore = inject(AdminStore);
  private readonly service = inject(AdminService);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly session = inject(SessionStorageService);
  private readonly authStore = inject(AuthStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly sound = inject(SoundService);
  private readonly reloadOwn = injectReloadOwnAccount();

  protected readonly modes: readonly AdminOperation[] = ['give', 'remove'];
  protected readonly modeKeys = MODE_KEYS;
  protected readonly maxPokemon = MAX_BATCH_POKEMON;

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

  /** What the whole batch does when it is sent */
  protected readonly operation = signal<AdminOperation>('give');
  protected readonly batch = signal<readonly AdminResource[]>([]);
  /** What would be sent: taking Pokémon away says no level */
  private readonly outgoing = computed(() =>
    this.operation() === 'give' ? [...this.batch()] : withoutLevels(this.batch()),
  );
  /** The batch with the name and picture of each line */
  protected readonly lines = computed(() =>
    this.outgoing().map((resource) => ({
      ...resourceView(resource, this.languageService, this.pokemonStore.pokemons())!,
      quantity: resource.quantity,
    })),
  );
  protected readonly tooManyPokemon = computed(
    () => pokemonCount(this.batch()) > MAX_BATCH_POKEMON,
  );
  /** The batch being saved as a set, apart from the batch itself */
  protected readonly savingSet = signal<BatchSetDraft | null>(null);
  protected readonly setError = signal<TranslationKey | null>(null);
  protected readonly picking = signal(false);
  /** Items to hold the account has, which cannot be given again */
  protected readonly ownedObjects = signal<ReadonlySet<string>>(new Set());
  protected readonly reviewing = signal(false);
  protected readonly sent = signal<readonly AdminSentBatch[]>([]);

  protected readonly alwaysShiny = computed(() => this.session.user()?.alwaysShiny === true);
  protected readonly sending = signal(false);
  protected readonly confirming = signal<Confirming | null>(null);

  constructor() {
    const wanted = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('user'));
    if (Number.isInteger(wanted) && wanted > 0) {
      this.targetId.set(wanted);
    }
    // A set sent from the saved batches starts the batch
    this.batch.set(this.adminStore.takeLoadedBatch() ?? []);
    void this.loadPage();
  }

  protected chooseAccount(option: SelectOption): void {
    this.targetId.set(Number(option.id));
  }

  protected openPicker(): void {
    this.picking.set(true);
    void this.loadOwned();
  }

  /** Only to say it: without it the API still gives nothing twice */
  private async loadOwned(): Promise<void> {
    const target = this.target();
    this.ownedObjects.set(new Set());
    // What is taken away has to be there
    if (!target || this.operation() === 'remove') {
      return;
    }
    try {
      const { objects } = await this.adminStore.run(() => this.service.ownedObjects(target.id));
      if (this.target()?.id === target.id) {
        this.ownedObjects.set(new Set(objects));
      }
    } catch {
      // Asked again the next time it opens
    }
  }

  protected closePicker(): void {
    this.picking.set(false);
  }

  /** What is already in the batch keeps its quantity */
  protected addResources(resources: readonly AdminResource[]): void {
    this.batch.update((batch) => mergeResources(batch, resources));
    this.closePicker();
  }

  protected openSaveSet(): void {
    this.setError.set(null);
    this.savingSet.set({ name: '', icon: DEFAULT_SET_ICON, resources: [...this.batch()] });
  }

  protected async saveSet(draft: BatchSetDraft): Promise<void> {
    if (this.sending()) {
      return;
    }
    this.sending.set(true);
    this.setError.set(null);
    try {
      await this.adminStore.run(() => this.service.createSet(draft));
      this.savingSet.set(null);
      this.toasts.success(this.translate('adminSets.saved', { name: draft.name }));
    } catch (error) {
      if (!(error instanceof ConfirmationCancelledError)) {
        this.setError.set(setErrorKey(error));
      }
    } finally {
      this.sending.set(false);
    }
  }

  protected clear(): void {
    this.batch.set([]);
  }

  /** The modal said yes: one request with the whole batch */
  protected async sendBatch(): Promise<void> {
    const target = this.target();
    const operation = this.operation();
    const resources = this.outgoing();
    this.reviewing.set(false);
    if (!target || !resources.length || this.sending()) {
      return;
    }
    const result = await this.send(
      () => this.service.sendBatch(target.id, { operation, resources }),
      target,
    );
    if (result) {
      this.report(operation, target, result.value);
    }
  }

  /** Date and time of a batch, as the language writes them */
  protected when(createdAt: string): string {
    return new Intl.DateTimeFormat(this.languageService.language(), {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(createdAt));
  }

  protected async toggleAlwaysShiny(): Promise<void> {
    const enabled = !this.alwaysShiny();
    const own = this.own();
    if (!own) {
      return;
    }
    const done = await this.send(() => this.service.setAlwaysShiny(enabled), own);
    const token = this.session.token();
    const user = this.session.user();
    if (!done || !token || !user) {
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
   * told in a red notice.
   */
  private async send<T>(
    request: () => Observable<T>,
    target: AdminUser,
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
        this.toasts.error(this.translate(changeErrorKey(error), { name: target.username }));
      }
      return null;
    } finally {
      this.sending.set(false);
    }
  }

  /** A batch that changed nothing stays, to be fixed; the others are done with */
  private report(operation: AdminOperation, target: AdminUser, result: AdminBatchResult): void {
    const name = target.username;
    if (!result.resources.some(({ applied }) => applied > 0)) {
      this.toasts.error(this.translate('adminResources.batchNothing', { name }));
      return;
    }
    const short = shortList(result, this.languageService, this.pokemonStore.pokemons());
    const key = operation === 'give' ? 'adminResources.batchGiven' : 'adminResources.batchRemoved';
    const message = this.translate(key, { name });
    this.toasts.success(
      short
        ? `${message}. ${this.translate('adminResources.batchShort', { list: short })}`
        : message,
    );
    this.sound.play('purchase');
    this.clear();
    void this.loadSent();
  }

  /** The last batches are only shown: without them the panel works all the same */
  private async loadSent(): Promise<void> {
    try {
      const { batches } = await this.adminStore.run(() => this.service.sentBatches());
      this.sent.set(batches);
    } catch {
      // Asked again after the next batch
    }
  }

  /** One after the other, so that the password is asked for once, or not again when refused */
  private async loadPage(): Promise<void> {
    if (await this.loadAccounts()) {
      await this.loadSent();
    }
  }

  /**
   * Every account but the other admins, page after page. False when the password was not typed.
   */
  private async loadAccounts(): Promise<boolean> {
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
      if (error instanceof ConfirmationCancelledError) {
        return false;
      }
      this.accountsFailed.set(true);
    }
    this.accounts.set(found.filter((user) => user.role !== 'ADMIN'));
    return true;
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
