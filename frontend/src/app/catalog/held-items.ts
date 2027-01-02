import { signal } from '@angular/core';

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

const known = signal<ReadonlyMap<string, HeldItem>>(new Map());

/**
 * Every item to hold, in the order of the catalog. `scripts/held-items.mjs` makes it, with the same
 * copy for the server; a backend test checks both agree.
 */
export function loadHeldItems(): Promise<readonly HeldItem[]> {
  items ??= import('./held-items.json').then((loaded) => {
    const all = loaded.default as HeldItem[];
    known.set(new Map(all.map((item) => [item.id, item])));
    return all;
  });
  return items;
}

/**
 * The item with that name, once the catalog is here, which this asks for. It reads a signal, so
 * whatever shows the item follows it.
 */
export function heldItem(id: string): HeldItem | null {
  void loadHeldItems();
  return known().get(id) ?? null;
}

/** The berries pile up and are spent; there is only one of each of the others */
export function isHeldBerry(id: string): boolean {
  return id.endsWith('-berry');
}

/** They are not held: once owned, they count for the whole team while they are enabled */
const GLOBAL_ITEMS: ReadonlySet<string> = new Set(['lucky-egg', 'amulet-coin']);

export function isGlobalItem(id: string): boolean {
  return GLOBAL_ITEMS.has(id);
}

/** The filters of the items to hold, in their order. The rare ones only show in their own and in all */
export const HELD_ITEM_FILTERS = [
  'all',
  'berries',
  'boosters',
  'plates',
  'incenses',
  'gems',
  'support',
  'species',
  'rewards',
  'rare',
] as const;

export type HeldItemFilter = (typeof HELD_ITEM_FILTERS)[number];

const FAMILY_FILTERS: Record<HeldItemFamily, HeldItemFilter> = {
  'type-booster': 'boosters',
  plate: 'plates',
  incense: 'incenses',
  gem: 'gems',
  offense: 'support',
  defense: 'support',
  recovery: 'support',
  'stat-raiser': 'support',
  field: 'support',
  tactical: 'support',
  drawback: 'support',
  species: 'species',
  reward: 'rewards',
  'status-berry': 'berries',
  'healing-berry': 'berries',
  'type-berry': 'berries',
  'pinch-berry': 'berries',
  'reaction-berry': 'berries',
};

/** The filter an item is under, besides the one of all */
export function filterOf({ family, rarity }: HeldItem): HeldItemFilter {
  return rarity === 'rare' ? 'rare' : FAMILY_FILTERS[family];
}

/** The rare ones first, as when the whole catalog is shown */
export function raresFirst(items: readonly HeldItem[]): HeldItem[] {
  const rare = ({ rarity }: HeldItem) => rarity === 'rare';
  return [...items.filter(rare), ...items.filter((item) => !rare(item))];
}

export function heldItemIconUrl({ icon }: HeldItem): string | null {
  return icon && `${SPRITES_URL}/${icon}`;
}
