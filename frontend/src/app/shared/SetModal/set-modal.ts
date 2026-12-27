import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { AdminResource, BatchSetDraft, SetLimit } from '../../models/admin.model';
import { BatchLinesComponent } from '../BatchLines/batch-lines';
import { IconPickerComponent } from '../IconPicker/icon-picker';
import { iconSrc } from '../IconPicker/icon-source';
import { LimitEditorComponent } from '../LimitEditor/limit-editor';
import { cleanLimit, DEFAULT_LIMIT, isLimitComplete } from '../LimitEditor/limit-text';
import { ResourcePickerComponent } from '../ResourcePicker/resource-picker';
import { mergeResources, pokemonCount } from '../resources/resource-view';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { SpriteListDirective } from '../SpriteList/sprite-list';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The longest name of a set */
export const SET_NAME_MAX = 40;
/** The most lines a set or the starting batch takes */
export const SET_LINES_MAX = 500;
/** The most Pokémon copies of a set, which are those of a batch */
export const SET_POKEMON_MAX = 2000;
/** The most Pokémon copies a new trainer is given */
export const STARTING_POKEMON_MAX = 100;

type Tab = 'materials' | 'icon' | 'limit';

/**
 * Modal to save or edit a set: its name, its icon, what it gives and the limit of the TESTERs, on a
 * copy that the parent only gets on saving. For the starting batch there is only what it gives,
 * which may be nothing.
 * «Add resources» opens the picker over this modal.
 */
@Component({
  selector: 'app-set-modal',
  templateUrl: './set-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    BatchLinesComponent,
    IconPickerComponent,
    ResourcePickerComponent,
    LimitEditorComponent,
    PgIconComponent,
    SpriteListDirective,
  ],
})
export class SetModalComponent {
  readonly heading = input.required<string>();
  readonly initial = input.required<BatchSetDraft>();
  readonly startingBatch = input(false);
  readonly saving = input(false);
  /** Why the last save was refused */
  readonly error = input<TranslationKey | null>(null);
  readonly saved = output<BatchSetDraft>();
  readonly closed = output<void>();

  protected readonly tabs: readonly { id: Tab; key: TranslationKey }[] = [
    { id: 'materials', key: 'adminSets.materialsTab' },
    { id: 'icon', key: 'adminSets.iconTab' },
    { id: 'limit', key: 'adminSets.limitTab' },
  ];
  protected readonly nameMax = SET_NAME_MAX;
  protected readonly linesMax = SET_LINES_MAX;
  protected readonly iconSrc = iconSrc;

  protected readonly tab = signal<Tab>('materials');
  protected readonly picking = signal(false);
  protected readonly name = linkedSignal(() => this.initial().name);
  protected readonly icon = linkedSignal(() => this.initial().icon);
  protected readonly resources = linkedSignal<readonly AdminResource[]>(
    () => this.initial().resources,
  );
  protected readonly limit = linkedSignal<SetLimit>(() => this.initial().limit ?? DEFAULT_LIMIT);
  protected readonly incompleteLimit = computed(
    () => !this.startingBatch() && !isLimitComplete(this.limit()),
  );
  protected readonly pokemonMax = computed(() =>
    this.startingBatch() ? STARTING_POKEMON_MAX : SET_POKEMON_MAX,
  );
  protected readonly tooManyPokemon = computed(
    () => pokemonCount(this.resources()) > this.pokemonMax(),
  );
  protected readonly tooManyLines = computed(() => this.resources().length > SET_LINES_MAX);
  protected readonly canSave = computed(
    () =>
      !this.saving() &&
      !this.tooManyPokemon() &&
      !this.tooManyLines() &&
      !this.incompleteLimit() &&
      (this.startingBatch() || (!!this.name().trim() && this.resources().length > 0)),
  );

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected typeName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  protected addResources(added: readonly AdminResource[]): void {
    this.resources.update((resources) => mergeResources(resources, added));
    this.picking.set(false);
  }

  protected save(): void {
    if (this.canSave()) {
      this.saved.emit({
        name: this.name().trim(),
        icon: this.icon(),
        resources: [...this.resources()],
        // The starting batch has no limit
        ...(this.startingBatch() ? {} : { limit: cleanLimit(this.limit()) }),
      });
    }
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
