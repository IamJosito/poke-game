import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../i18n/translations';
import { PokemonType } from '../models/pokemon-detail.model';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';

/** In the order of the zones they first come out in */
const LURE_TYPES: readonly PokemonType[] = [
  'normal',
  'grass',
  'flying',
  'water',
  'electric',
  'bug',
  'poison',
  'rock',
  'ground',
  'fighting',
  'ghost',
  'psychic',
  'dark',
  'ice',
  'steel',
  'fire',
  'dragon',
  'fairy',
];

/** The type of the lure of a zone: any but those it already favours */
@Component({
  selector: 'app-lure-dialog',
  templateUrl: './lure-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe, TypeLabelComponent],
})
export class LureDialogComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** «in the Coast», already translated */
  readonly where = input.required<string>();
  readonly zoneTypes = input.required<readonly PokemonType[]>();
  /** The lure there is */
  readonly current = input<PokemonType | null>(null);
  readonly failed = input(false);
  readonly picked = output<PokemonType>();
  readonly closed = output<void>();

  protected readonly chosen = linkedSignal(() => this.current());
  protected readonly types = computed(() =>
    LURE_TYPES.map((id) => ({
      id,
      taken: this.zoneTypes().includes(id),
      name: `types.${id}` as TranslationKey,
    })),
  );

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
