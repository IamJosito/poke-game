import { DecimalPipe, NgOptimizedImage, PercentPipe } from '@angular/common';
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
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslationKey } from '../../i18n/translations';
import { PokemonType, StatName } from '../../models/pokemon-detail.model';
import { Pokemon } from '../../models/pokemon.model';
import { LanguageService } from '../../services/language.service';
import { PokemonDetailService } from '../../services/pokemon-detail.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SpriteViewerComponent } from '../SpriteViewer/sprite-viewer';

/** Highest base stat a Pokémon can have, which fills its bar */
const MAX_STAT = 255;

/** Dark enough for the white text on them */
const TYPE_COLORS: Record<PokemonType, string> = {
  normal: '#6d6d4e',
  fire: '#b8461a',
  water: '#3763c2',
  electric: '#8a6d00',
  grass: '#3d7a28',
  ice: '#2b7575',
  fighting: '#a82a22',
  poison: '#8a348a',
  ground: '#85631c',
  flying: '#6650b0',
  psychic: '#b8305b',
  bug: '#5f6d18',
  rock: '#746322',
  ghost: '#5a4580',
  dragon: '#5a2ad1',
  dark: '#574437',
  steel: '#5f5f80',
  fairy: '#9c416d',
};

/** Modal over the Pokédex with the details of a caught Pokémon */
@Component({
  selector: 'app-pokemon-detail',
  templateUrl: './pokemon-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DecimalPipe, PercentPipe, NgOptimizedImage, SpriteViewerComponent],
})
export class PokemonDetailComponent {
  private readonly service = inject(PokemonDetailService);
  protected readonly language = inject(LanguageService).language;

  readonly pokemon = input.required<Pokemon>();
  /** Pokémon that can appear in the evolution family */
  readonly pool = input.required<Pokemon[]>();
  /** The rest of the family only shows once it is caught too */
  readonly capturedIds = input.required<ReadonlySet<number>>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly resource = rxResource({
    params: () => this.pokemon().id,
    stream: ({ params }) => this.service.detail(params),
  });

  protected readonly total = computed(() =>
    this.resource.hasValue()
      ? this.resource.value().stats.reduce((sum, stat) => sum + stat.value, 0)
      : 0,
  );

  protected readonly evolutionStages = computed(() => {
    if (!this.resource.hasValue()) {
      return [];
    }
    const byId = new Map(this.pool().map((pokemon) => [pokemon.id, pokemon]));
    return this.resource
      .value()
      .evolutionStages.map((ids) => ids.flatMap((id) => byId.get(id) ?? []));
  });

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected typeLabel(type: PokemonType): TranslationKey {
    return `types.${type}`;
  }

  protected typeColor(type: PokemonType): string {
    return TYPE_COLORS[type];
  }

  protected statLabel(stat: StatName): TranslationKey {
    return `stats.${stat}`;
  }

  protected statWidth(value: number): number {
    return (value / MAX_STAT) * 100;
  }

  /** The dialog covers the whole window, so a click on it is a click outside the card */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }
}
