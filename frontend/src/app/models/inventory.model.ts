import { PokemonCopy } from './capture.model';
import { AdminResource } from './admin.model';
import { Wallet } from './wallet.model';

/** Units of one item */
export type Item = { id: string; quantity: number };

/**
 * The berry working until `endsAt`, which is `secondsLeft` after the server answered: the
 * countdown goes by that, so the clock of the device does not matter
 */
export type ActiveBerry = { id: string; endsAt: string; secondsLeft: number };

/** What the trainer owns; the answer of `GET /api/inventory` */
export type Inventory = {
  pokeballs: Item[];
  berries: Item[];
  /** Card styles, characters, themes and sound packs bought, as `card-style:pixel` or `theme:league` */
  cosmetics: string[];
  /** Poké Balls given just now as the starter pack, so it can be told once */
  starterPack: number;
  /** Everything of the starting batch given just now, so it can be told once */
  starterBatch?: AdminResource[];
  /** The berry working, `null` when there is none */
  activeBerry?: ActiveBerry | null;
};

export const EMPTY_INVENTORY: Inventory = {
  pokeballs: [],
  berries: [],
  cosmetics: [],
  starterPack: 0,
};

export type ItemKind =
  | 'ball'
  | 'berry'
  | 'card-style'
  | 'trainer-sprite'
  | 'theme'
  | 'soundStyle'
  | 'effect'
  /** An item to hold that is not a berry */
  | 'held-item';

/** What is bought only once and then kept with the inventory; the items to hold are apart */
export type CosmeticKind = Exclude<ItemKind, 'ball' | 'berry' | 'held-item'>;

/** Balls and berries are bought by the unit; everything else only once */
export function stacks(kind: ItemKind): kind is 'ball' | 'berry' {
  return kind === 'ball' || kind === 'berry';
}

/** One line of the cart, as the server takes it: it works out the prices on its own */
export type CartLine = { kind: ItemKind; id: string; quantity: number };

/** A ball given when the balls are gone; `granted` is false once today's are spent */
export type Rescue = { granted: boolean; rescuesLeft: number; inventory: Inventory };

export type Checkout = {
  charged: number;
  /** Balls that came free with the purchase */
  gifts: Item[];
  wallet: Wallet;
  inventory: Inventory;
};

/** What a visitor has after a request, with the signed wallet their browser keeps */
export type GuestInventory = {
  wallet: Wallet;
  inventory: Inventory;
  token: string;
  /** Only when the starting batch has just given Pokémon */
  copies?: PokemonCopy[];
};
export type GuestRescue = Rescue & { wallet: Wallet; token: string };
export type GuestCheckout = Checkout & { token: string };

export function cosmeticKey(kind: CosmeticKind, id: string): string {
  return `${kind}:${id}`;
}

/** The most units of one ball or berry an account can have, in the whole game */
export const ITEM_MAX = 999;
