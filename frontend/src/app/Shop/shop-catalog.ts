import { heldItem, isHeldBerry } from '../catalog/held-items';
import { BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { BallDefinition } from '../Minigames/CircleCatch/balls/ball.model';
import { ItemKind } from '../models/inventory.model';
import { BERRIES, berryOf } from '../shared/Wallet/berries';
import { CardStyle, SoundStyle, Theme, TrainerSprite } from '../models/trainer.model';
import { CARD_STYLES, SOUND_STYLES, THEMES, TRAINER_SPRITES } from '../Trainer/catalog/catalog';
import prices from './ball-prices.json';
import { EFFECTS } from './effect-catalog';

/** One purchase gives a gift ball for each this many balls */
export const BALLS_FOR_A_GIFT = prices.ballsForAGift;
export const GIFT_BALL = prices.giftBall;
/** The most units of one item a cart takes */
export const MAX_QUANTITY = prices.maxQuantity;

export type BallOnSale = { ball: BallDefinition; price: number };

/** The balls the shop sells, in its order. The server has the same prices and is the one that charges */
export const BALLS_ON_SALE: readonly BallOnSale[] = prices.balls.map(({ id, price }) => ({
  ball: BALLS.find(({ name }) => name === id)!,
  price,
}));

/** Card styles, characters, themes and sound packs that cost something: the free ones need no buying */
export const STYLES_ON_SALE: readonly CardStyle[] = CARD_STYLES.filter(({ price }) => price > 0);
export const SPRITES_ON_SALE: readonly TrainerSprite[] = TRAINER_SPRITES.filter(
  ({ price }) => price > 0,
);
export const THEMES_ON_SALE: readonly Theme[] = THEMES.filter(({ price }) => price > 0);

export const SOUND_STYLES_ON_SALE: readonly SoundStyle[] = SOUND_STYLES.filter(
  ({ price }) => price > 0,
);

const PRICES = new Map<string, number>([
  ...BALLS_ON_SALE.map(({ ball, price }) => [`ball:${ball.name}`, price] as const),
  ...BERRIES.map(({ id, price }) => [`berry:${id}`, price] as const),
  ...prices.items.map(({ id, price }) => [`item:${id}`, price] as const),
  ...STYLES_ON_SALE.map(({ id, price }) => [`card-style:${id}`, price] as const),
  ...SPRITES_ON_SALE.map(({ id, price }) => [`trainer-sprite:${id}`, price] as const),
  ...THEMES_ON_SALE.map(({ id, price }) => [`theme:${id}`, price] as const),
  ...SOUND_STYLES_ON_SALE.map(({ id, price }) => [`soundStyle:${id}`, price] as const),
  ...EFFECTS.map(({ id, price }) => [`effect:${id}`, price] as const),
]);

/**
 * Price of one unit, or `null` for what is not on sale. The items to hold and the berries that only
 * work in battle are in a catalog of their own, asked for with the first of them
 */
export function priceOf(kind: ItemKind, id: string): number | null {
  const price = PRICES.get(`${kind}:${id}`);
  if (price === undefined && (kind === 'held-item' || kind === 'berry')) {
    return isHeldBerry(id) === (kind === 'berry') ? (heldItem(id)?.price ?? null) : null;
  }
  return price ?? null;
}

/** What only an account can have: the items to hold and the berries that only work in battle */
export function isAccountOnly(kind: ItemKind, id: string): boolean {
  return kind === 'held-item' || (kind === 'berry' && berryOf(id) === null);
}

/** Gift balls a purchase of [balls] balls brings */
export function giftsFor(balls: number): number {
  return Math.floor(balls / BALLS_FOR_A_GIFT);
}
