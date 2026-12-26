import { BattleEvent } from '../models/battle.model';
import type { AbilityId } from '../shared/BattleAnimations/own/abilities';

/**
 * What an ability does that its own animation already shows, by the type of the event that tells it.
 * Effect Spore and Synchronize are not here: theirs do not show which status they give
 */
const SHOWS: Partial<Record<AbilityId, BattleEvent['type']>> = {
  drought: 'weather',

  static: 'statusApplied',
  'flame-body': 'statusApplied',
  'poison-point': 'statusApplied',
  'poison-touch': 'statusApplied',
  'cute-charm': 'message',
  aftermath: 'damage',
  'liquid-ooze': 'damage',

  intimidate: 'statChange',
  download: 'statChange',
  justified: 'statChange',
  rattled: 'statChange',
  'anger-point': 'statChange',
  'weak-armor': 'statChange',
  steadfast: 'statChange',
  moxie: 'statChange',
  competitive: 'statChange',
  defiant: 'statChange',
  'lightning-rod': 'statChange',

  blaze: 'boost',
  torrent: 'boost',
  overgrow: 'boost',
  swarm: 'boost',
  'flash-fire': 'boost',

  'volt-absorb': 'heal',
  'water-absorb': 'heal',
  'dry-skin': 'heal',
  'rain-dish': 'heal',
  'ice-body': 'heal',
  'natural-cure': 'statusCured',
  'shed-skin': 'statusCured',
  hydration: 'statusCured',

  sturdy: 'message',
};

/** The events right after an ability whose effect is not to be seen again once its animation is */
export function shownBy(ability: string, rest: BattleEvent[]): BattleEvent[] {
  const type = SHOWS[ability as AbilityId];
  return (
    rest
      // Weak Armor lowers a stat and raises another one
      .slice(0, ability === 'weak-armor' ? 2 : 1)
      .filter((event) => event.type === type && !(event.type === 'statChange' && !event.change))
  );
}
