import { ItemRarity } from '../catalog/held-items';
import { Wallet } from './wallet.model';

export type DailyGiftStatus = {
  /** Whether today's gift is still to open */
  available: boolean;
  /** Today in Spain, which is when the day changes */
  day: string;
  /** Until the next gift, as the server counts it */
  secondsToNext: number;
};

export type ClaimedGift = {
  itemId: string;
  /** `special` is the Rare Candy */
  rarity: ItemRarity | 'special';
  /** What was paid as the account already had the item; null when it is new */
  money: number | null;
  wallet: Wallet;
};
