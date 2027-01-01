import { DecimalPipe, NgOptimizedImage, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslationKey } from '../../i18n/translations';
import { StatName } from '../../models/pokemon-detail.model';
import { LanguageService } from '../../services/language.service';
import { PokemonDetailService } from '../../services/pokemon-detail.service';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../../shared/Screen/screen.component';
import { SpeciesNumberPipe } from '../../shared/SpeciesNumberPipe/species-number.pipe';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../../shared/TypeLabel/type-label';
import { CaptureStore } from '../../store/capture.store';
import { PokemonStore } from '../../store/pokemon.store';
import { PokedexPosition } from '../pokedex-position';
import { BreedingCardComponent } from '../BreedingCard/breeding-card';
import { SpriteViewerComponent } from '../SpriteViewer/sprite-viewer';

/** Highest base stat a Pokémon can have, which fills its bar */
const MAX_STAT = 255;

/** Screen with the details of a caught Pokémon, at /pokedex/:id */
@Component({
  selector: 'app-pokemon-detail',
  templateUrl: './pokemon-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DecimalPipe,
    SpeciesNumberPipe,
    PercentPipe,
    NgOptimizedImage,
    ScreenComponent,
    PgIconComponent,
    SpriteViewerComponent,
    TypeLabelComponent,
    BreedingCardComponent,
  ],
})
export class PokemonDetailComponent {
  private readonly service = inject(PokemonDetailService);
  private readonly router = inject(Router);
  protected readonly language = inject(LanguageService).language;
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);

  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  private readonly id = computed(() => Number(this.params()?.get('id')));
  protected readonly pokemon = computed(
    () => this.pokemonStore.pokemons().find((pokemon) => pokemon.id === this.id()) ?? null,
  );
  /** Which Pokémon are caught is only known once both lists are here */
  private readonly ready = computed(
    () =>
      !this.pokemonStore.loading() &&
      !this.captureStore.loading() &&
      !this.pokemonStore.error() &&
      !this.captureStore.loadError(),
  );
  /** Only a caught Pokémon of the Pokédex has this screen */
  protected readonly shown = computed(() => {
    const pokemon = this.pokemon();
    return pokemon && this.captureStore.capturedIds().has(pokemon.id) ? pokemon : null;
  });

  protected readonly resource = rxResource({
    params: () => this.shown()?.id,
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
    const byId = new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon]));
    return this.resource
      .value()
      .evolutionStages.map((ids) => ids.flatMap((id) => byId.get(id) ?? []));
  });

  constructor() {
    const position = inject(PokedexPosition);
    effect(() => {
      const shown = this.shown();
      if (shown) {
        // Back in the Pokédex, this one is the chosen one
        position.selectedId = shown.id;
      } else if (this.ready()) {
        void this.router.navigate(['/pokedex'], { replaceUrl: true });
      }
    });
  }

  protected statLabel(stat: StatName): TranslationKey {
    return `stats.${stat}`;
  }

  protected statWidth(value: number): number {
    return (value / MAX_STAT) * 100;
  }
}
