import { heldItem, HeldItemFamily, isHeldBerry } from '../catalog/held-items';
import { TranslationKey } from '../i18n/translations';
import { BattleEvent, ItemFate, MessageKey, SideId } from '../models/battle.model';
import type { ItemPart } from '../shared/BattleAnimations/item-animations';
import type { MoveSound } from '../sound/move-sounds';

/**
 * What is seen, heard and said when an item goes off. `said` may use {item}, {name} for who holds
 * it, {rival} for who is in front, {move} for the last one it has used and {stat} for the one it
 * raises
 */
export type ItemShow = {
  part?: ItemPart;
  sound: MoveSound;
  /** Heard after `sound`, once the item has done its thing */
  effect?: MoveSound;
  said: TranslationKey;
  /** It bursts once it has done its thing */
  bursts?: boolean;
  /** What comes after it is seen with it, and must not be seen twice */
  shows?: boolean;
};

/** Those of the families that do not only change the numbers */
const SHOWS: Partial<Record<HeldItemFamily, ItemShow>> = {
  gem: { part: 'boost', sound: 'itemUse', said: 'battleItems.gem', bursts: true },
  'type-berry': { part: 'protect', sound: 'berryBite', said: 'battleItems.typeBerry' },
};

/** Those that need words of their own, or another part than the one of what comes after them */
const OWN: Record<string, ItemShow> = {
  'air-balloon': { part: 'protect', sound: 'itemUse', said: 'battleItems.floats' },
  'focus-band': { part: 'protect', sound: 'itemUse', said: 'battleItems.endures' },
  'focus-sash': { part: 'protect', sound: 'itemUse', said: 'battleItems.endures', bursts: true },
  'safety-goggles': { part: 'protect', sound: 'itemUse', said: 'battleItems.protects' },
  'clear-amulet': { part: 'protect', sound: 'itemUse', said: 'battleItems.keepsStats' },
  'ability-shield': { part: 'protect', sound: 'itemUse', said: 'battleItems.keepsAbility' },
  'power-herb': { part: 'boost', sound: 'itemUse', said: 'battleItems.charges' },
  'quick-claw': {
    part: 'raise',
    sound: 'itemUse',
    effect: 'statRise',
    said: 'battleItems.goesFirst',
  },
  'lagging-tail': { sound: 'itemUse', said: 'battleItems.goesLast' },
  'full-incense': { sound: 'itemUse', said: 'battleItems.goesLast' },
  'eject-button': { sound: 'itemUse', said: 'battleItems.leaves' },
  'eject-pack': { sound: 'itemUse', said: 'battleItems.leaves' },
  'red-card': { sound: 'itemUse', said: 'battleItems.sendsOff' },
  'white-herb': {
    part: 'raise',
    sound: 'itemUse',
    effect: 'statRise',
    said: 'battleItems.restoresStats',
  },
  'mental-herb': {
    part: 'heal',
    sound: 'itemUse',
    effect: 'statusHealed',
    said: 'battleItems.clearsMind',
  },
  'flame-orb': { sound: 'itemUse', said: 'battleItems.suffers' },
  'toxic-orb': { sound: 'itemUse', said: 'battleItems.suffers' },
  'sticky-barb': { sound: 'itemUse', said: 'battleItems.suffers' },
};

/** The balloon as it goes, and the barb as it sticks to somebody else */
const POPS: ItemShow = { part: 'break', sound: 'itemBreak', said: 'battleItems.pops' };
const STICKS: ItemShow = { sound: 'itemUse', said: 'battleItems.sticks' };

const PLAIN: ItemShow = { sound: 'itemUse', said: 'battleItems.used' };
/** The stats it raises are those of who is in front, which `used` would not tell */
const COPIES: ItemShow = { sound: 'itemUse', said: 'battleItems.copies' };
const EATEN: ItemShow = { sound: 'berryBite', said: 'battleItems.eaten' };

/** What is told of an item in a message that comes after it */
const MESSAGES: Partial<Record<MessageKey, Pick<ItemShow, 'part' | 'effect'>>> = {
  PP_RESTORED: { part: 'heal', effect: 'healing' },
  PUMPED: { part: 'raise', effect: 'statRise' },
  AIMING: { part: 'raise', effect: 'statRise' },
  RUSHES: { part: 'raise', effect: 'statRise' },
};

/** How each of the other things that happen to an item is seen, heard and told */
export const FATES: Record<ItemFate, ItemShow> = {
  REMOVED: { part: 'break', sound: 'itemBreak', said: 'battleItems.removed' },
  BURNED: { part: 'break', sound: 'itemBreak', said: 'battleItems.burned' },
  CORRODED: { part: 'break', sound: 'itemBreak', said: 'battleItems.corroded' },
  THROWN: { sound: 'itemUse', said: 'battleItems.thrown' },
  OFFERED: { part: 'boost', sound: 'itemUse', said: 'battleItems.offered' },
  REVEALED: { sound: 'itemUse', said: 'battleItems.revealed' },
  EATEN: { sound: 'berryBite', said: 'battleItems.stolenBite' },
  STOLEN: { sound: 'itemUse', said: 'battleItems.stolen' },
  SWAPPED: { sound: 'itemUse', said: 'battleItems.swapped' },
  GIVEN: { sound: 'itemUse', said: 'battleItems.given' },
  RECYCLED: { sound: 'itemUse', said: 'battleItems.recycled' },
  HARVESTED: { sound: 'itemUse', said: 'battleItems.harvested' },
  PICKED_UP: { sound: 'itemUse', said: 'battleItems.pickedUp' },
};

/** Those after which `side` holds the item */
export const GAINED: ItemFate[] = [
  'STOLEN',
  'SWAPPED',
  'GIVEN',
  'RECYCLED',
  'HARVESTED',
  'PICKED_UP',
];

/** Whether what comes `after` an item tells that it has just stuck to `side` */
export function sticksTo(side: SideId, after?: BattleEvent): boolean {
  return after?.type === 'message' && after.key === 'BARB_STUCK' && after.side === side;
}

/** What the item of `side` does, by whether it is `spent` and what happens right `after` it goes off */
export function showOf(item: string, side: SideId, spent: boolean, after?: BattleEvent): ItemShow {
  if (item === 'air-balloon' && spent) {
    return POPS;
  }
  if (sticksTo(side, after)) {
    return STICKS;
  }
  if (item in OWN) {
    return OWN[item];
  }
  const family = heldItem(item)?.family;
  const own = family && SHOWS[family];
  if (own) {
    return own;
  }
  const berry = isHeldBerry(item);
  const show = berry ? EATEN : item === 'mirror-herb' ? COPIES : PLAIN;
  if (!after || !('side' in after) || after.side !== side) {
    return show;
  }
  switch (after.type) {
    case 'heal':
      return { ...show, part: 'heal', effect: 'healing', said: 'battleItems.heals', shows: true };
    case 'statusCured':
      return { ...show, part: 'heal', effect: 'statusHealed', shows: true };
    case 'statChange':
      return after.change > 0
        ? {
            ...show,
            part: 'raise',
            shows: true,
            effect: after.change > 1 ? 'statRiseHigh' : 'statRise',
            ...(berry && {
              said: after.change > 1 ? 'battleItems.raisesHigh' : 'battleItems.raises',
            }),
          }
        : show;
    case 'damage':
      // It is what it holds that hurts it, which the loss of HP does not tell
      return after.source === 'OWN_ITEM' ? { ...show, said: 'battleItems.losesHp' } : show;
    case 'message':
      return { ...show, ...MESSAGES[after.key], shows: after.key in MESSAGES };
    default:
      return show;
  }
}
