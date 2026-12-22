import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { PokedexCatalog } from '../../catalog/pokedex-catalog';
import { TranslationKey } from '../../i18n/translations';
import { StatValues } from '../../models/capture.model';
import { LanguageService } from '../../services/language.service';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

type StatKey = keyof StatValues;

/** The stats a nature raises (rows) and lowers (columns), in the order of the games */
const GRID_STATS: readonly { key: StatKey; label: TranslationKey }[] = [
  { key: 'attack', label: 'stats.attack' },
  { key: 'defense', label: 'stats.defense' },
  { key: 'speed', label: 'stats.speed' },
  { key: 'specialAttack', label: 'stats.special-attack' },
  { key: 'specialDefense', label: 'stats.special-defense' },
];

/** The neutral nature of each stat, which sits on the diagonal */
const NEUTRAL: Record<string, string> = {
  attack: 'hardy',
  defense: 'docile',
  speed: 'serious',
  specialAttack: 'bashful',
  specialDefense: 'quirky',
};

type Cell = {
  id: string;
  name: string;
  neutral: boolean;
  up: StatKey | null;
  down: StatKey | null;
};

/**
 * Modal with the 25 natures in a 5 × 5 table: the stat each raises along the rows and the one it
 * lowers along the columns, so the neutral ones fall on the diagonal. It only says which one was
 * picked; the parent decides what that means.
 */
@Component({
  selector: 'app-nature-modal',
  templateUrl: './nature-modal.html',
  styleUrl: './nature-modal.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
})
export class NatureModalComponent {
  private readonly language = inject(LanguageService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly catalog = input.required<PokedexCatalog>();
  /** Id of the nature the place has now */
  readonly selected = input<string | null>(null);
  readonly picked = output<string>();
  readonly closed = output<void>();

  protected readonly stats = GRID_STATS;

  protected readonly rows = computed((): Cell[][] => {
    const { natures } = this.catalog();
    const lang = this.language.language();
    const byEffect = new Map(
      Object.entries(natures).map(([id, { up, down }]) => [`${up}/${down}`, id]),
    );
    return GRID_STATS.map(({ key: up }) =>
      GRID_STATS.map(({ key: down }): Cell => {
        const neutral = up === down;
        const id = neutral ? NEUTRAL[up] : (byEffect.get(`${up}/${down}`) ?? '');
        return {
          id,
          name: natures[id]?.[lang] ?? id,
          neutral,
          up: neutral ? null : up,
          down: neutral ? null : down,
        };
      }),
    );
  });

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
