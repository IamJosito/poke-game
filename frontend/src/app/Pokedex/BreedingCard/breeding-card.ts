import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
} from '@angular/core';
import { BREEDING_LOADER } from '../../Idle/Daycare/breeding-loader';
import { hatchBattles, offspringSpecies, speciesBlock } from '../../catalog/breeding';
import { LEGENDARIES } from '../../catalog/species';
import { TranslationKey } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { PokemonStore } from '../../store/pokemon.store';

const DITTO = 132;

/** What a species needs to breed at the daycare, in its Pokédex entry */
@Component({
  selector: 'app-breeding-card',
  templateUrl: './breeding-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'contents' },
})
export class BreedingCardComponent {
  private readonly pokemonStore = inject(PokemonStore);
  private readonly language = inject(LanguageService);
  private readonly loadBreeding = inject(BREEDING_LOADER);

  readonly pokemonId = input.required<number>();
  /** Chance of being female, from 0 to 1; `null` for genderless species */
  readonly femaleRatio = input.required<number | null>();

  /** Downloaded with the first entry that shows it */
  protected readonly data = resource({ loader: () => this.loadBreeding() });

  protected readonly card = computed(() => {
    if (!this.data.hasValue()) {
      return null;
    }
    const data = this.data.value();
    const id = this.pokemonId();
    const species = data[id];
    const groups = species.groups.map((group) =>
      this.language.translate(`eggGroups.${group}` as TranslationKey),
    );
    const block = speciesBlock(data, id);
    let partner: TranslationKey;
    if (block === 'baby') {
      partner = 'breeding.baby';
    } else if (block) {
      partner = LEGENDARIES.includes(id) ? 'breeding.legendary' : 'breeding.nobody';
    } else if (id === DITTO) {
      partner = 'breeding.ditto';
    } else {
      partner = this.femaleRatio() === null ? 'breeding.onlyDitto' : 'breeding.opposite';
    }

    // Of a female of the species and a Ditto; a Ditto has no eggs of its own
    const born = offspringSpecies(
      data,
      { pokemonId: id, gender: 'female' },
      { pokemonId: DITTO, gender: null },
    );
    const names = born.map(
      (one) =>
        this.pokemonStore.pokemons().find((pokemon) => pokemon.id === one)?.displayName ??
        `#${one}`,
    );
    return {
      groups: groups.join(' · '),
      partner,
      hatches: born.length
        ? {
            key: (born.length > 1
              ? 'breeding.hatchesEither'
              : 'breeding.hatches') as TranslationKey,
            params: { first: names[0], second: names[1] ?? '', count: hatchBattles(data, born[0]) },
          }
        : null,
    };
  });
}
