import { BattleEvent } from '../models/battle.model';
import type { AbilityId } from '../shared/BattleAnimations/own/abilities';

/**
 * What an ability does that its own animation already shows, by the type of the event that tells it.
 * Effect Spore and Synchronize are not here: theirs do not show which status they give
 */
const SHOWS: Partial<Record<AbilityId, BattleEvent['type']>> = {
  drought: 'weather',
  drizzle: 'weather',
  'sand-stream': 'weather',
  'snow-warning': 'weather',

  static: 'statusApplied',
  'flame-body': 'statusApplied',
  'poison-point': 'statusApplied',
  'poison-touch': 'statusApplied',
  'cute-charm': 'message',
  aftermath: 'damage',
  'liquid-ooze': 'damage',
  'rough-skin': 'damage',
  'iron-barbs': 'damage',
  'bad-dreams': 'damage',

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
  'sap-sipper': 'statChange',
  'speed-boost': 'statChange',
  moody: 'statChange',
  'storm-drain': 'statChange',
  'motor-drive': 'statChange',
  'wind-rider': 'statChange',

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
  'poison-heal': 'heal',
  'natural-cure': 'statusCured',
  'shed-skin': 'statusCured',
  hydration: 'statusCured',

  sturdy: 'message',

  pickpocket: 'itemMoved',
};

/** Those that lower a stat and raise another one */
const TWO_STATS = ['weak-armor', 'moody'];

/**
 * Whether a stat goes the way its ability shows it: it can still change, and it is not that of a
 * Contrary in front of an Intimidate, which goes up
 */
const asShown = (ability: string, change: number): boolean =>
  ability === 'intimidate' ? change < 0 : change !== 0;

/** The events right after an ability whose effect is not to be seen again once its animation is */
export function shownBy(ability: string, rest: BattleEvent[]): BattleEvent[] {
  const type = SHOWS[ability as AbilityId];
  return rest
    .slice(0, TWO_STATS.includes(ability) ? 2 : 1)
    .filter(
      (event) =>
        event.type === type && (event.type !== 'statChange' || asShown(ability, event.change)),
    );
}
