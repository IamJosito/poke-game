import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  CatalogMove,
  LEARN_METHODS,
  LearnableMove,
  MoveClass,
  PokedexCatalog,
} from '../../catalog/pokedex-catalog';
import { TranslationKey } from '../../i18n/translations';
import { PokemonType } from '../../models/pokemon-detail.model';
import { LanguageService } from '../../services/language.service';
import { FilterChipsComponent, FilterOption } from '../FilterChips/filter-chips';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { POKEMON_TYPES, typeColor } from '../TypeLabel/type-style';
import { TypeLabelComponent } from '../TypeLabel/type-label';

/** Without accents nor capitals, so a search finds "Fuerza Pura" as "fuerza" */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

const CLASS_KEYS: Record<MoveClass, TranslationKey> = {
  physical: 'moveModal.classPhysical',
  special: 'moveModal.classSpecial',
  status: 'moveModal.classStatus',
};

/** How the move is learnt, in few words: «Level 12», «TM»… */
function wayOf({ method, level }: LearnableMove, language: LanguageService): string {
  if (method === null) {
    return language.translate('moveModal.known');
  }
  if (method !== 'level') {
    return language.translate(`moveModal.${method}`);
  }
  return level === 0
    ? language.translate('moveModal.evolving')
    : language.translate('moveModal.atLevel', { level: level ?? 1 });
}

type Row = {
  id: string;
  name: string;
  description: string;
  move: CatalogMove;
  color: string;
  classKey: TranslationKey;
  way: string;
  taken: boolean;
};

/**
 * Modal to choose a move among [moves], each with how it is learnt. The search and the filters, by
 * type and by the way of learning it, are always in sight over the list. It knows nothing about training: it says which move was picked (`null` for an empty
 * place, when [allowEmpty] is on) and the parent decides what that means.
 */
@Component({
  selector: 'app-move-modal',
  templateUrl: './move-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe, FilterChipsComponent, TypeLabelComponent],
})
export class MoveModalComponent {
  private readonly language = inject(LanguageService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  readonly catalog = input.required<PokedexCatalog>();
  /** The moves that can be chosen */
  readonly moves = input.required<readonly LearnableMove[]>();
  /** The move the place has now */
  readonly selected = input<string | null>(null);
  /** Moves that cannot be chosen, like those of the other places; they show greyed out */
  readonly taken = input<readonly string[]>([]);
  /** Offers the empty place, shown in grey */
  readonly allowEmpty = input(true);
  readonly picked = output<string | null>();
  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly type = signal<string>('all');
  protected readonly method = signal<string>('all');

  protected readonly filters = computed((): FilterOption[] => [
    { id: 'all', label: this.language.translate('moveModal.allTypes') },
    ...POKEMON_TYPES.map((type: PokemonType) => ({
      id: type,
      label: this.language.translate(`types.${type}`),
    })),
  ]);

  /** Only the ways there is some move of; none when they are all of the same */
  protected readonly methods = computed((): FilterOption[] => {
    const used = new Set(this.moves().map(({ method }) => method));
    const ways = LEARN_METHODS.filter((method) => used.has(method));
    return ways.length < 2
      ? []
      : [
          { id: 'all', label: this.language.translate('moveModal.allMethods') },
          ...ways.map((id) => ({ id, label: this.language.translate(`moveModal.${id}`) })),
        ];
  });

  protected readonly rows = computed((): Row[] => {
    const lang = this.language.language();
    const catalog = this.catalog();
    const query = plain(this.query());
    const type = this.type();
    const method = this.method();
    const taken = new Set(this.taken());
    return this.moves()
      .flatMap((learnt) => {
        const move = catalog.moves[learnt.id];
        return move ? [{ learnt, id: learnt.id, move }] : [];
      })
      .filter(
        ({ learnt, move }) =>
          (type === 'all' || move.type === type) &&
          (method === 'all' || learnt.method === method) &&
          plain(move[lang]).includes(query),
      )
      .map(({ learnt, id, move }) => ({
        id,
        move,
        name: move[lang],
        description: move.desc[lang],
        color: typeColor(move.type),
        classKey: CLASS_KEYS[move.cls],
        way: wayOf(learnt, this.language),
        taken: taken.has(id) && id !== this.selected(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, lang));
  });

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.toTop();
  }

  protected filterType(type: string): void {
    this.type.set(type);
    this.toTop();
  }

  protected filterMethod(method: string): void {
    this.method.set(method);
    this.toTop();
  }

  /** Another list starts from its beginning, however far the one before was scrolled */
  private toTop(): void {
    this.list().nativeElement.scrollTop = 0;
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
