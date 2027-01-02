import { ItemKind } from './inventory.model';

/** What has a price: what the shop sells and what can only be sold back */
export type PriceKind = ItemKind | 'material' | 'recipe' | 'pickaxe' | 'training';

export type PriceType = 'buy' | 'sell';

/** A purchase price that is not the one of the catalog */
export type ChangedPrice = { kind: PriceKind; id: string; price: number };

/** Response of `GET /api/prices` */
export type ChangedPrices = {
  prices: ChangedPrice[];
  /** What the account pays of each price of the shop, in percent, with the upgrade that lowers it */
  shopPercent?: number;
  /** The same for the training zone */
  trainingPercent?: number;
};

/** The prices of one thing now; `null` for what it cannot be done with */
export type ItemPrice = { kind: PriceKind; id: string; buy: number | null; sell: number | null };

/** Response of `GET /api/admin/prices` */
export type ItemPrices = { items: ItemPrice[] };
