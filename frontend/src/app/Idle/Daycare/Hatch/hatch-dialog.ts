import { NgOptimizedImage } from '@angular/common';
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
import { Router, RouterLink } from '@angular/router';
import { BoxPosition } from '../../../Box/box-position';
import { CommonCatalog, loadCommonCatalog } from '../../../catalog/pokedex-catalog';
import { TranslationKey } from '../../../i18n/translations';
import { DaycarePair, Hatch } from '../../../models/daycare.model';
import { LanguageService } from '../../../services/language.service';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../../sound/sound.service';
import { DaycareStore } from '../../../store/daycare.store';
import { PokemonStore } from '../../../store/pokemon.store';
import { shinySpriteUrl, spriteUrl } from '../../../transformer/pokemon.transformer';

/** One trait of the hatchling and the name of the parent it comes from, if it does */
type Trait = { label: TranslationKey; value: string; from: string | null };

/** Opens a ready egg and presents what hatches, with what it inherited and from whom */
@Component({
  selector: 'app-hatch-dialog',
  templateUrl: './hatch-dialog.html',
  styleUrl: './hatch-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgOptimizedImage, PgIconComponent, RouterLink],
})
export class HatchDialogComponent {
  private readonly daycare = inject(DaycareStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly language = inject(LanguageService).language;
  private readonly sound = inject(SoundService);
  private readonly router = inject(Router);
  private readonly boxPosition = inject(BoxPosition);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** The couple as it was when asked, whose parents name where each trait comes from */
  readonly pair = input.required<DaycarePair>();
  readonly closed = output<void>();

  protected readonly busy = signal(false);
  protected readonly hatch = signal<Hatch | null>(null);
  /** Why the egg did not open */
  protected readonly problem = signal<'full' | 'failed' | null>(null);
  private readonly catalog = signal<CommonCatalog | null>(null);

  private readonly speciesName = (id: number): string =>
    this.pokemonStore.pokemons().find((pokemon) => pokemon.id === id)?.displayName ?? `#${id}`;

  protected readonly name = computed(() => {
    const born = this.hatch();
    return born ? this.speciesName(born.copy.pokemonId) : '';
  });

  protected readonly sprite = computed(() => {
    const born = this.hatch();
    if (!born) {
      return '';
    }
    const { pokemonId, shiny } = born.copy;
    return shiny ? shinySpriteUrl(pokemonId) : spriteUrl(pokemonId);
  });

  protected readonly traits = computed((): Trait[] => {
    const born = this.hatch();
    const catalog = this.catalog();
    if (!born || !catalog) {
      return [];
    }
    const language = this.language();
    const { nature, ability } = born.copy;
    const from = (copyId: number | null) => {
      const parent = this.pair().parents.find((one) => one.copyId === copyId);
      return parent ? (parent.nickname ?? this.speciesName(parent.pokemonId)) : null;
    };
    return [
      {
        label: 'daycare.nature',
        value: catalog.natures[nature]?.[language] ?? nature,
        from: from(born.natureFrom),
      },
      {
        label: 'daycare.ability',
        value: catalog.abilities[ability]?.[language] ?? ability,
        from: from(born.abilityFrom),
      },
      ...born.eggMoves.map(({ move, copyId }): Trait => ({
        label: 'daycare.eggMove',
        value: catalog.moves[move]?.[language] ?? move,
        from: from(copyId),
      })),
    ];
  });

  constructor() {
    // Ahead of the answer, so the names are there with it. Without them the ids are shown
    loadCommonCatalog().then(
      (catalog) => this.catalog.set(catalog),
      () => this.catalog.set({ species: {}, natures: {}, abilities: {}, moves: {} }),
    );
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected async open(): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    this.sound.play('shake');
    const outcome = await this.daycare.hatch(this.pair().id);
    this.busy.set(false);
    if ('copy' in outcome) {
      this.hatch.set(outcome);
      this.sound.play(outcome.copy.shiny ? 'shiny' : 'jRaro');
    } else {
      this.sound.play('wrong');
      this.problem.set(outcome.code === 'BOXES_FULL' ? 'full' : 'failed');
    }
  }

  protected seeInBox(): void {
    this.boxPosition.box = this.hatch()!.copy.box ?? 1;
    this.closed.emit();
    void this.router.navigateByUrl('/box');
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    // Closing while the server answers would lose the sight of what hatched
    if (!this.busy()) {
      this.sound.play('close');
      this.closed.emit();
    }
  }
}
