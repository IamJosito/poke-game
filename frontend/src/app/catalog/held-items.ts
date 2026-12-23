type Names = { es: string; en: string };

/** `rare` items are won, never sold */
export type ItemRarity = 'common' | 'uncommon' | 'rare';

export type HeldItemFamily =
  | 'type-booster'
  | 'incense'
  | 'plate'
  | 'gem'
  | 'offense'
  | 'defense'
  | 'recovery'
  | 'stat-raiser'
  | 'field'
  | 'tactical'
  | 'drawback'
  | 'species'
  | 'reward'
  | 'status-berry'
  | 'healing-berry'
  | 'type-berry'
  | 'pinch-berry'
  | 'reaction-berry';

/**
 * An item a Pokémon can hold, by its PokeAPI item name, with a null price when it is not sold and a
 * null icon when PokeAPI has none.
 */
export type HeldItem = {
  id: string;
  name: Names;
  description: Names;
  family: HeldItemFamily;
  rarity: ItemRarity;
  price: number | null;
  icon: string | null;
};

const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';

/** Loaded the first time it is needed, and kept for the next ones */
let items: Promise<readonly HeldItem[]> | null = null;

/**
 * Every item to hold, in the order of the catalog. `scripts/held-items.mjs` makes it, with the same
 * copy for the server; a backend test checks both agree.
 */
export function loadHeldItems(): Promise<readonly HeldItem[]> {
  items ??= import('./held-items.json').then((loaded) => loaded.default as HeldItem[]);
  return items;
}

export function heldItemIconUrl({ icon }: HeldItem): string | null {
  return icon && `${SPRITES_URL}/${icon}`;
}
