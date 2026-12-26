import { inject, Injectable } from '@angular/core';
import { filterOf, heldItem, HeldItemFilter } from '../../catalog/held-items';
import { PokemonCopy } from '../../models/capture.model';
import { LanguageService } from '../../services/language.service';
import { SpeciesNames } from '../Friends/Trades/trade-names';

/** The names that are plural in Spanish, for the texts that agree with them */
const PLURALS = new Set([
  'leftovers',
  'heavy-duty-boots',
  'choice-specs',
  'wise-glasses',
  'black-glasses',
]);

/** What the items to hold and the Pokémon that hold them are called */
@Injectable({ providedIn: 'root' })
export class HeldItemNames {
  private readonly language = inject(LanguageService);
  private readonly species = inject(SpeciesNames);

  /** Empty until the catalog is here */
  item(id: string): string {
    return heldItem(id)?.name[this.language.language()] ?? '';
  }

  description(id: string): string {
    return heldItem(id)?.description[this.language.language()] ?? '';
  }

  /** What kind of item it is, as «Gem» */
  kind(id: string): string {
    const item = heldItem(id);
    const kind = item && (filterOf(item) as Exclude<HeldItemFilter, 'all'>);
    return kind ? this.language.translate(`heldItemKinds.${kind}`) : '';
  }

  isPlural(id: string): boolean {
    return PLURALS.has(id);
  }

  isRare(id: string): boolean {
    return heldItem(id)?.rarity === 'rare';
  }

  pokemon({ nickname, pokemonId }: PokemonCopy): string {
    return nickname ?? this.species.of(pokemonId);
  }
}
