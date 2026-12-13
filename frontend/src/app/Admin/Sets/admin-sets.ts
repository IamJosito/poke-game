import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { TranslationKey } from '../../i18n/translations';
import { AdminResource, BatchSet, BatchSetDraft } from '../../models/admin.model';
import { AdminService } from '../../services/admin.service';
import { LanguageService } from '../../services/language.service';
import { CardComponent } from '../../shared/Card/card.component';
import { ConfirmDialogComponent } from '../../shared/ConfirmDialog/confirm-dialog';
import { DEFAULT_SET_ICON } from '../../shared/IconPicker/icon-source';
import { limitPhrase } from '../../shared/LimitEditor/limit-text';
import { resourceView } from '../../shared/resources/resource-view';
import { SetModalComponent } from '../../shared/SetModal/set-modal';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';
import { AdminStore, ConfirmationCancelledError } from '../../store/admin.store';
import { AuthStore } from '../../store/auth.store';
import { PokemonStore } from '../../store/pokemon.store';
import { injectReloadOwnAccount, setErrorKey, shortList } from '../admin-account';

/**
 * What the modal is open for: editing a set, editing the starting batch or saving the starting
 * batch as a new set
 */
type Editing =
  | { kind: 'set'; id: number; draft: BatchSetDraft }
  | { kind: 'start' | 'saveStart'; draft: BatchSetDraft };

const HEADINGS: Record<Editing['kind'], TranslationKey> = {
  set: 'adminSets.editSet',
  start: 'adminSets.editStarting',
  saveStart: 'adminSets.saveAsSet',
};

/**
 * The saved batches: each one can be given to the own account, taken to the resources screen,
 * edited or deleted. Also what every new trainer is given.
 */
@Component({
  selector: 'app-admin-sets',
  templateUrl: './admin-sets.html',
  // Half a rem between the cards
  host: { class: 'flex flex-col gap-2' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardComponent, TranslatePipe, DecimalPipe, SetModalComponent, ConfirmDialogComponent],
})
export class AdminSetsComponent {
  private readonly adminStore = inject(AdminStore);
  private readonly service = inject(AdminService);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly authStore = inject(AuthStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly router = inject(Router);
  private readonly sound = inject(SoundService);
  private readonly reloadOwn = injectReloadOwnAccount();

  protected readonly headings = HEADINGS;
  /** `null` until the API answers */
  protected readonly sets = signal<readonly BatchSet[] | null>(null);
  private readonly starting = signal<readonly AdminResource[] | null>(null);
  protected readonly startingLines = computed(
    () =>
      this.starting()?.map((resource) => ({
        ...resourceView(resource, this.languageService, this.pokemonStore.pokemons())!,
        quantity: resource.quantity,
      })) ?? null,
  );
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly editing = signal<Editing | null>(null);
  protected readonly modalError = signal<TranslationKey | null>(null);
  protected readonly deleting = signal<BatchSet | null>(null);

  constructor() {
    void this.load();
  }

  /** One request after the other, so that the password is asked for once */
  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      const { sets } = await this.adminStore.run(() => this.service.sets());
      this.sets.set(sets);
      const { resources } = await this.adminStore.run(() => this.service.startingBatch());
      this.starting.set(resources);
    } catch (error) {
      if (!(error instanceof ConfirmationCancelledError)) {
        this.failed.set(true);
      }
    }
  }

  protected async apply(set: BatchSet): Promise<void> {
    const done = await this.send(() => this.service.applySet(set.id));
    if (!done) {
      return;
    }
    this.reloadOwn();
    const result = done.value;
    if (!result.resources.some(({ applied }) => applied > 0)) {
      const name = this.authStore.user()?.username ?? '';
      this.toasts.error(this.translate('adminResources.batchNothing', { name }));
      return;
    }
    const short = shortList(result, this.languageService, this.pokemonStore.pokemons());
    const message = this.translate('adminSets.applied', { name: set.name });
    this.toasts.success(
      short
        ? `${message}. ${this.translate('adminResources.batchShort', { list: short })}`
        : message,
    );
    this.sound.play('purchase');
  }

  protected loadIntoBatch(set: BatchSet): void {
    this.adminStore.loadIntoBatch(set.resources);
    void this.router.navigateByUrl('/admin/resources');
  }

  protected edit({ id, name, icon, resources, limit }: BatchSet): void {
    this.open({ kind: 'set', id, draft: { name, icon, resources, limit } });
  }

  protected limitOf({ limit }: BatchSet): string {
    return limitPhrase(limit, this.languageService);
  }

  protected editStarting(kind: 'start' | 'saveStart'): void {
    const resources = [...(this.starting() ?? [])];
    this.open({ kind, draft: { name: '', icon: DEFAULT_SET_ICON, resources } });
  }

  protected async save(draft: BatchSetDraft): Promise<void> {
    const editing = this.editing();
    if (!editing || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.modalError.set(null);
    try {
      if (editing.kind === 'start') {
        const { resources } = await this.adminStore.run(() =>
          this.service.saveStartingBatch({ resources: draft.resources }),
        );
        this.starting.set(resources);
        this.toasts.success(this.translate('adminSets.startingSaved'));
      } else {
        const saved = await this.adminStore.run(() =>
          editing.kind === 'set'
            ? this.service.updateSet(editing.id, draft)
            : this.service.createSet(draft),
        );
        this.sets.update((sets) => replaceOrAdd(sets ?? [], saved));
        this.toasts.success(this.translate('adminSets.saved', { name: saved.name }));
      }
      this.editing.set(null);
    } catch (error) {
      if (!(error instanceof ConfirmationCancelledError)) {
        this.modalError.set(setErrorKey(error));
      }
    } finally {
      this.busy.set(false);
    }
  }

  /** The modal said yes */
  protected async remove(): Promise<void> {
    const set = this.deleting();
    this.deleting.set(null);
    if (!set || !(await this.send(() => this.service.deleteSet(set.id)))) {
      return;
    }
    this.sets.update((sets) => sets?.filter(({ id }) => id !== set.id) ?? null);
    this.toasts.success(this.translate('adminSets.deleted', { name: set.name }));
  }

  private open(editing: Editing): void {
    this.modalError.set(null);
    this.editing.set(editing);
  }

  /** A refusal is told in a red notice; a set that is gone leaves the list */
  private async send<T>(request: () => Observable<T>): Promise<{ value: T } | null> {
    this.busy.set(true);
    try {
      return { value: await this.adminStore.run(request) };
    } catch (error) {
      if (!(error instanceof ConfirmationCancelledError)) {
        const key = setErrorKey(error);
        this.toasts.error(this.translate(key));
        if (key === 'adminSets.notFound') {
          void this.load();
        }
      }
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  private translate(key: TranslationKey, params: Record<string, string | number> = {}): string {
    return this.languageService.translate(key, params);
  }
}

function replaceOrAdd(sets: readonly BatchSet[], saved: BatchSet): BatchSet[] {
  return sets.some(({ id }) => id === saved.id)
    ? sets.map((set) => (set.id === saved.id ? saved : set))
    : [...sets, saved];
}
