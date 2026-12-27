import { Battle, BattleMode } from '../models/battle.model';

/**
 * Kept while a battle is being played. Leaving the screen removes it, so finding it means the page
 * was reloaded halfway
 */
export const ONGOING_KEY = 'pokegame.battle';

/** `zone` and `leader` are those of the address, so only the same address goes on with the battle */
export type Ongoing = { mode: BattleMode; zone?: string; leader?: string; gained: number };

/**
 * The experience won in a battle of the league, which can be left and gone on with days later, by the
 * id of the battle. Of the last one only
 */
export const LEAGUE_GAINED_KEY = 'pokegame.leagueGained';

export function keepLeagueGained(id: Battle['id'], gained: number): void {
  globalThis.localStorage?.setItem(LEAGUE_GAINED_KEY, JSON.stringify({ id, gained }));
}

export function leagueGained(battle: Battle): number {
  const stored = globalThis.localStorage?.getItem(LEAGUE_GAINED_KEY);
  const kept = stored ? (JSON.parse(stored) as { id: Battle['id']; gained: number }) : null;
  return kept?.id === battle.id ? kept.gained : 0;
}

/** Those an address can ask for, besides the story */
const MODES = ['arcade', 'wild', 'gym', 'league', 'tournament'] as const;

export function modeOf(asked: string | null): BattleMode {
  return MODES.find((mode) => mode === asked) ?? 'story';
}

/** What an address asks for besides the mode: the zone or, in a gym, the leader. The Arcade, the league and the tournament have none */
export function placeOf(
  mode: BattleMode,
  asked: { get(name: string): string | null },
): Pick<Ongoing, 'zone' | 'leader'> {
  const name = mode === 'gym' ? 'leader' : 'zone';
  const place =
    mode === 'arcade' || mode === 'league' || mode === 'tournament' ? null : asked.get(name);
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
