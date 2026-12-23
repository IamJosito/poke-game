import { heldItem, HeldItemFamily, isHeldBerry } from '../catalog/held-items';
import { TranslationKey } from '../i18n/translations';
import { BattleEvent, MessageKey, SideId } from '../models/battle.model';
import type { ItemPart } from '../shared/BattleAnimations/item-animations';
import type { MoveSound } from '../sound/move-sounds';

/**
 * What is seen, heard and said when an item goes off. `said` may use {item}, {name} for who holds
 * it, {move} for the last one it has used and {stat} for the one it raises
 */
export type ItemShow = {
  part?: ItemPart;
  sound: MoveSound;
  /** Heard after `sound`, once the item has done its thing */
  effect?: MoveSound;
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
const EATEN: ItemShow = { sound: 'berryBite', said: 'battleItems.eaten' };

/** What is told of an item in a message that comes after it */
const MESSAGES: Partial<Record<MessageKey, Pick<ItemShow, 'part' | 'effect'>>> = {
  PP_RESTORED: { part: 'heal', effect: 'healing' },
  PUMPED: { part: 'raise', effect: 'statRise' },
  AIMING: { part: 'raise', effect: 'statRise' },
  RUSHES: { part: 'raise', effect: 'statRise' },
};

/** What the item of `side` does, by what happens right `after` it goes off */
export function showOf(item: string, side: SideId, after?: BattleEvent): ItemShow {
  const family = heldItem(item)?.family;
  const own = family && SHOWS[family];
  if (own) {
    return own;
  }
  const berry = isHeldBerry(item);
  const show = berry ? EATEN : PLAIN;
  if (!after || !('side' in after) || after.side !== side) {
    return show;
  }
  switch (after.type) {
    case 'heal':
      return { ...show, part: 'heal', effect: 'healing', said: 'battleItems.heals' };
    case 'statusCured':
      return { ...show, part: 'heal', effect: 'statusHealed' };
    case 'statChange':
      return after.change > 0
        ? {
            ...show,
            part: 'raise',
            effect: after.change > 1 ? 'statRiseHigh' : 'statRise',
            ...(berry && {
              said: after.change > 1 ? 'battleItems.raisesHigh' : 'battleItems.raises',
            }),
          }
        : show;
    case 'message':
      return { ...show, ...MESSAGES[after.key] };
    default:
      return show;
  }
}
