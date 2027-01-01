import { Wallet } from './wallet.model';

/** The groups of the shiny token shop, in the order it shows them */
export const SHINY_GROUPS = [
  'wild',
  'battle',
  'pokemon',
  'daycare',
  'gathering',
  'economy',
  'style',
] as const;

export type ShinyGroup = (typeof SHINY_GROUPS)[number];

/** An upgrade on sale: its price is in shiny tokens. One not available yet cannot be bought */
export type ShinyUpgrade = { id: string; group: ShinyGroup; price: number; available: boolean };

/** The whole shop, the ids of the upgrades of the account and its tokens */
export type ShinyShop = { upgrades: ShinyUpgrade[]; owned: string[]; shinyTokens: number };

export type ShinyPurchase = { owned: string[]; wallet: Wallet };
