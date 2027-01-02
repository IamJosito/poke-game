import { heldItem, heldItemIconUrl, isHeldBerry } from '../../catalog/held-items';
import { BALLS, ballSpriteUrl } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { AdminResource } from '../../models/admin.model';
import { ITEM_MAX } from '../../models/inventory.model';
import { PickaxeId } from '../../models/mine.model';
import { Pokemon } from '../../models/pokemon.model';
import { CANDY_IMAGE, RARE_CANDY } from '../../models/candy.model';
import { PriceKind } from '../../models/price.model';
import { CardLayout, ThemeId } from '../../models/trainer.model';
import { TrainingPriceId } from '../../models/training.model';
import { POKEDOLLARS_MAX, SHINY_TOKENS_MAX } from '../../models/wallet.model';
import { LanguageService } from '../../services/language.service';
import {
  findCardStyle,
  findSoundStyle,
  findTheme,
  soundStyleTape,
} from '../../Trainer/catalog/catalog';
import { shinySpriteUrl, spriteUrl } from '../../transformer/pokemon.transformer';
import { trainerSpriteName, trainerSpriteUrl } from '../../transformer/trainer.transformer';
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

export function resourceKey(resource: ResourceRef): string {
  const { itemId, currency, pokemonId, shiny, level } = resource;
  if (itemId) {
    return `item:${itemId}`;
  }
  if (currency) {
    return `currency:${currency}`;
  }
  return `pokemon:${pokemonId}:${!!shiny}${level ? `:${level}` : ''}${detailsKey(resource)}`;
}

/** Two copies with other data are other lines, so what is chosen of them is part of the key */
function detailsKey(resource: ResourceRef) {
  const { experience, gender, nickname, nature, ability, moves, points, heldItem } = resource;
  const chosen = [experience, gender, nickname, nature, ability, moves, points];
  if (heldItem) {
    chosen.push(heldItem);
  }
  return chosen.some((detail) => detail !== undefined && detail !== null)
    ? `:${JSON.stringify(chosen)}`
    : '';
}

/** An item to hold that is not a berry: there is only one of each */
export function isObject(itemId: string): boolean {
  return !isHeldBerry(itemId) && heldItem(itemId) !== null;
}

/** The most of a resource a batch line takes, which is also the most an account has of items */
export function resourceMax({ currency, itemId, heldItem }: ResourceRef): number {
  // Only one copy can bring the only one there is of an item
  if ((itemId && isObject(itemId)) || (heldItem && isObject(heldItem))) {
    return 1;
  }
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

/** The levels a Pokémon can be given at */
export const LEVEL_MIN = 2;
export const LEVEL_MAX = 100;
/** The level a Pokémon added to a batch starts with */
export const PICKED_LEVEL = 5;

/** Puts together the lines of the same thing, adding their quantities */
export function joinResources(resources: readonly AdminResource[]): AdminResource[] {
  const lines = new Map<string, AdminResource>();
  for (const resource of resources) {
    const key = resourceKey(resource);
    const same = lines.get(key);
    lines.set(
      key,
      same
        ? { ...same, quantity: Math.min(resourceMax(same), same.quantity + resource.quantity) }
        : resource,
    );
  }
  return [...lines.values()];
}

/** A Pokémon line with no level is sent with the one the batch shows for it */
export function withLevels(resources: readonly AdminResource[]): AdminResource[] {
  return joinResources(
    resources.map((resource) =>
      resource.pokemonId ? { ...resource, level: resource.level ?? PICKED_LEVEL } : resource,
    ),
  );
}

/** A batch that takes Pokémon away says no level */
export function withoutLevels(resources: readonly AdminResource[]): AdminResource[] {
  return joinResources(resources.map(({ level: _level, ...resource }) => resource));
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
  const { itemId, currency, pokemonId, shiny, level } = resource;
  const key = resourceKey(resource);
  if (itemId) {
    if (itemId === RARE_CANDY) {
      const name = language.translate('candy.name');
      return { key, name, sprite: CANDY_IMAGE, symbol: null, shiny: false };
    }
    const ball = BALLS.find(({ name }) => name === itemId);
    const berry = BERRIES.some(({ id }) => id === itemId);
    const item = workshopItemName(itemId, language);
    // The catalog of the items to hold is only asked for when nothing else is called so
    const held = ball || berry || item ? null : heldItem(itemId);
    return {
      key,
      name: ball
        ? ball.label[language.language()]
        : berry
          ? language.translate(berryNameKey(itemId))
          : (item ?? held?.name[language.language()] ?? itemId),
      sprite: ball
        ? ballSpriteUrl(ball)
        : berry
          ? berrySpriteUrl(itemId)
          : item
            ? workshopItemImage(itemId)
            : held && heldItemIconUrl(held),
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
    const name = pokemon?.displayName ?? `#${String(pokemonId).padStart(3, '0')}`;
    const levelled = level ? language.translate('adminResources.atLevel', { name, level }) : name;
    const item = resource.heldItem;
    return {
      key,
      name: item
        ? language.translate('adminResources.holding', {
            name: levelled,
            item: heldItem(item)?.name[language.language()] ?? item,
          })
        : levelled,
      sprite: shiny ? shinySpriteUrl(pokemonId) : spriteUrl(pokemonId),
      symbol: null,
      shiny: !!shiny,
    };
  }
  return null;
}

/** How something with a price shows: its name and what draws it */
export type PriceItemView = {
  name: string;
  sprite: string | null;
  /** Card styles, themes and pickaxes are drawn by the app instead of having a sprite */
  layout: CardLayout | null;
  theme: ThemeId | null;
  pickaxe: PickaxeId | null;
};

const PRICE_NAMES = {
  point: 'training.pricePoint',
  move: 'training.priceMove',
  nature: 'training.priceNature',
  ability: 'training.priceAbility',
} as const;

export function priceItemView(
  kind: PriceKind,
  id: string,
  language: LanguageService,
): PriceItemView {
  const view = { name: id, sprite: null, layout: null, theme: null, pickaxe: null };
  switch (kind) {
    case 'card-style': {
      const style = findCardStyle(id);
      return { ...view, name: style.name[language.language()], layout: style.layout };
    }
    case 'soundStyle': {
      const style = findSoundStyle(id);
      return { ...view, name: style.name[language.language()], sprite: soundStyleTape(style.id) };
    }
    case 'theme': {
      const theme = findTheme(id);
      return { ...view, name: theme.name[language.language()], theme: theme.id };
    }
    case 'trainer-sprite':
      return { ...view, name: trainerSpriteName(id), sprite: trainerSpriteUrl(id) };
    case 'pickaxe':
      return {
        ...view,
        name: language.translate(`pickaxes.${id as PickaxeId}`),
        pickaxe: id as PickaxeId,
      };
    case 'training':
      return { ...view, name: language.translate(PRICE_NAMES[id as TrainingPriceId]) };
    default: {
      const item = resourceView({ itemId: id }, language, [])!;
      return { ...view, name: item.name, sprite: item.sprite };
    }
  }
}
