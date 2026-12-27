import { BattleMode } from '../models/battle.model';

/**
 * Kept while a battle is being played. Leaving the screen removes it, so finding it means the page
 * was reloaded halfway
 */
export const ONGOING_KEY = 'pokegame.battle';

/** `zone` and `leader` are those of the address, so only the same address goes on with the battle */
export type Ongoing = { mode: BattleMode; zone?: string; leader?: string; gained: number };

export function modeOf(asked: string | null): BattleMode {
  return asked === 'arcade' || asked === 'wild' || asked === 'gym' ? asked : 'story';
}

/** What an address asks for besides the mode: the zone or, in a gym, the leader. The Arcade has none */
export function placeOf(
  mode: BattleMode,
  asked: { get(name: string): string | null },
): Pick<Ongoing, 'zone' | 'leader'> {
  const name = mode === 'gym' ? 'leader' : 'zone';
  const place = mode === 'arcade' ? null : asked.get(name);
  return place ? { [name]: place } : {};
}

/** The battle of that address that was being played when the page was reloaded. Browser only */
export function ongoingBattle(
  mode: BattleMode,
  { zone, leader }: Pick<Ongoing, 'zone' | 'leader'>,
): Ongoing | null {
  const stored = globalThis.sessionStorage?.getItem(ONGOING_KEY);
  const ongoing = stored ? (JSON.parse(stored) as Ongoing) : null;
  return ongoing?.mode === mode && ongoing.zone === zone && ongoing.leader === leader
    ? ongoing
    : null;
}
