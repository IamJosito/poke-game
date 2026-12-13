import { BALLS, ballSpriteUrl } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { AdminResource } from '../../models/admin.model';
import { ITEM_MAX } from '../../models/inventory.model';
import { Pokemon } from '../../models/pokemon.model';
import { POKEDOLLARS_MAX, SHINY_TOKENS_MAX } from '../../models/wallet.model';
import { LanguageService } from '../../services/language.service';
import { shinySpriteUrl, spriteUrl } from '../../transformer/pokemon.transformer';
import { workshopItemImage, workshopItemName } from '../../Workshop/workshop-items';
import { berryNameKey } from '../Wallet/ActiveBerry/active-berry';
import { BERRIES, berrySpriteUrl } from '../Wallet/berries';

/** What a resource is, whatever its quantity */
export type ResourceRef = Omit<AdminResource, 'quantity'>;

/** How a resource shows: its name and its picture, or a symbol for the currencies */
export type ResourceView = {
  /** The same for two lines of the same thing */
  key: string;
  name: string;
  sprite: string | null;
  symbol: string | null;
  shiny: boolean;
};

export function resourceKey({ itemId, currency, pokemonId, shiny }: ResourceRef): string {
  if (itemId) {
    return `item:${itemId}`;
  }
  return currency ? `currency:${currency}` : `pokemon:${pokemonId}:${!!shiny}`;
}

/** The most of a resource a batch line takes, which is also the most an account has of items */
export function resourceMax({ currency }: ResourceRef): number {
  if (currency === 'pokedollars') {
    return POKEDOLLARS_MAX;
  }
  return currency ? SHINY_TOKENS_MAX : ITEM_MAX;
}

/** Adds resources to a batch: what is already there keeps its quantity */
export function mergeResources(
  current: readonly AdminResource[],
  added: readonly AdminResource[],
): AdminResource[] {
  const keys = new Set(current.map(resourceKey));
  return [...current, ...added.filter((resource) => !keys.has(resourceKey(resource)))];
}

/** How many Pokémon copies a batch gives */
export function pokemonCount(resources: readonly AdminResource[]): number {
  return resources.reduce((sum, { pokemonId, quantity }) => sum + (pokemonId ? quantity : 0), 0);
}

/** Name and picture of a resource, or `null` when it names none */
export function resourceView(
  resource: ResourceRef,
  language: LanguageService,
  pokemons: readonly Pokemon[],
): ResourceView | null {
  const { itemId, currency, pokemonId, shiny } = resource;
  const key = resourceKey(resource);
  if (itemId) {
    const ball = BALLS.find(({ name }) => name === itemId);
    const berry = BERRIES.some(({ id }) => id === itemId);
    const item = workshopItemName(itemId, language);
    return {
      key,
      name: ball
        ? ball.label[language.language()]
        : berry
          ? language.translate(berryNameKey(itemId))
          : (item ?? itemId),
      sprite: ball
        ? ballSpriteUrl(ball)
        : berry
          ? berrySpriteUrl(itemId)
          : item
            ? workshopItemImage(itemId)
            : null,
      symbol: null,
      shiny: false,
    };
  }
  if (currency === 'pokedollars' || currency === 'shinyTokens') {
    return {
      key,
      name: language.translate(`wallet.${currency}` as const),
      sprite: null,
      symbol: currency === 'pokedollars' ? '₽' : '✦',
      shiny: false,
    };
  }
  if (pokemonId) {
    const pokemon = pokemons.find(({ id }) => id === pokemonId);
    return {
      key,
      name: pokemon?.displayName ?? `#${String(pokemonId).padStart(3, '0')}`,
      sprite: shiny ? shinySpriteUrl(pokemonId) : spriteUrl(pokemonId),
      symbol: null,
      shiny: !!shiny,
    };
  }
  return null;
}
