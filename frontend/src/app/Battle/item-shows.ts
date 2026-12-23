import { heldItem, HeldItemFamily } from '../catalog/held-items';
import { TranslationKey } from '../i18n/translations';
import type { ItemPart } from '../shared/BattleAnimations/item-animations';
import type { MoveSound } from '../sound/move-sounds';

/**
 * What is seen, heard and said when an item goes off. `said` may use {item}, {name} for who holds
 * it and {move} for the last one it has used
 */
export type ItemShow = {
  part?: ItemPart;
  sound: MoveSound;
  said: TranslationKey;
  /** It bursts once it has done its thing */
  bursts?: boolean;
};

/** Those of the families that do not only change the numbers */
const SHOWS: Partial<Record<HeldItemFamily, ItemShow>> = {
  gem: { part: 'boost', sound: 'itemUse', said: 'battleItems.gem', bursts: true },
  'type-berry': { part: 'protect', sound: 'berryBite', said: 'battleItems.typeBerry' },
};

const PLAIN: ItemShow = { sound: 'itemUse', said: 'battleItems.used' };

export function showOf(item: string): ItemShow {
  const family = heldItem(item)?.family;
  return (family && SHOWS[family]) ?? PLAIN;
}
