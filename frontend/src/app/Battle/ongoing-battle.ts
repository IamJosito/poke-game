import { Battle, BattleMode } from '../models/battle.model';
import { GymDifficulty } from '../models/gym.model';
import { difficultyOf, difficultyQuery } from '../services/gym-difficulty';

/**
 * Kept while a battle is being played. Leaving the screen removes it, so finding it means the page
 * was reloaded halfway
 */
export const ONGOING_KEY = 'pokegame.battle';

/** Each league has its own, as a battle of one and another of the other one can be halfway at once */
export function difficultyKey(key: string, difficulty: GymDifficulty = 'normal'): string {
  return difficulty === 'normal' ? key : `${key}.${difficulty}`;
}

/** What an address asks for besides the mode; `difficulty` is missing in the normal league */
export type Asked = { zone?: string; leader?: string; difficulty?: GymDifficulty };
/** With what the address asked for, so only the same address goes on with the battle */
export type Ongoing = Asked & { mode: BattleMode; gained: number };

/**
 * The experience won in a battle of the league, which can be left and gone on with days later, by the
 * id of the battle. Of the last one of each league only
 */
export const LEAGUE_GAINED_KEY = 'pokegame.leagueGained';

export function keepLeagueGained({ id, gymDifficulty }: Battle, gained: number): void {
  const key = difficultyKey(LEAGUE_GAINED_KEY, gymDifficulty);
  globalThis.localStorage?.setItem(key, JSON.stringify({ id, gained }));
}

export function leagueGained(battle: Battle): number {
  const key = difficultyKey(LEAGUE_GAINED_KEY, battle.gymDifficulty);
  const stored = globalThis.localStorage?.getItem(key);
  const kept = stored ? (JSON.parse(stored) as { id: Battle['id']; gained: number }) : null;
  return kept?.id === battle.id ? kept.gained : 0;
}

/** Those an address can ask for, besides the story */
const MODES = ['arcade', 'wild', 'gym', 'league', 'tournament', 'weekly'] as const;

export function modeOf(asked: string | null): BattleMode {
  return MODES.find((mode) => mode === asked) ?? 'story';
}

/**
 * What an address asks for besides the mode: the zone or, in a gym, the leader; and whether it is of the
 * hard league. The Arcade and the tournament have none
 */
export function placeOf(mode: BattleMode, asked: { get(name: string): string | null }): Asked {
  if (mode === 'arcade' || mode === 'tournament' || mode === 'weekly') {
    return {};
  }
  if (mode !== 'gym' && mode !== 'league') {
    const zone = asked.get('zone');
    return zone ? { zone } : {};
  }
  const leader = mode === 'gym' ? asked.get('leader') : null;
  return {
    ...(leader ? { leader } : {}),
    ...difficultyQuery(difficultyOf(asked)),
  };
}

/** The battle of that address that was being played when the page was reloaded. Browser only */
export function ongoingBattle(
  mode: BattleMode,
  { zone, leader, difficulty }: Asked,
): Ongoing | null {
  const stored = globalThis.sessionStorage?.getItem(difficultyKey(ONGOING_KEY, difficulty));
  const ongoing = stored ? (JSON.parse(stored) as Ongoing) : null;
  return ongoing?.mode === mode && ongoing.zone === zone && ongoing.leader === leader
    ? ongoing
    : null;
}
