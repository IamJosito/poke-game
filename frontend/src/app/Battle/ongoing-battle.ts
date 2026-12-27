import { BattleMode } from '../models/battle.model';

/**
 * Kept while a battle is being played. Leaving the screen removes it, so finding it means the page
 * was reloaded halfway
 */
export const ONGOING_KEY = 'pokegame.battle';

/** `zone` is the one of the address, so only the same address goes on with the battle */
export type Ongoing = { mode: BattleMode; zone?: string; gained: number };

export function modeOf(asked: string | null): BattleMode {
  return asked === 'arcade' || asked === 'wild' ? asked : 'story';
}

/** The battle of that address that was being played when the page was reloaded. Browser only */
export function ongoingBattle(mode: BattleMode, zone: string | null): Ongoing | null {
  const stored = globalThis.sessionStorage?.getItem(ONGOING_KEY);
  const ongoing = stored ? (JSON.parse(stored) as Ongoing) : null;
  return ongoing?.mode === mode && (ongoing.zone ?? null) === zone ? ongoing : null;
}
