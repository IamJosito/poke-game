/** Whether a member of a saved team can be used now, and why not */
export type SavedMemberState = 'available' | 'gone' | 'working' | 'daycare' | 'reserved';

/** A Pokémon of a saved team; one that is gone shows as it was when saved */
export type SavedMember = {
  copyId: number;
  pokemonId: number;
  shiny: boolean;
  nickname: string | null;
  state: SavedMemberState;
};

/** `inUse` when the ones of it that can be used are the team, in that order */
export type SavedTeam = { slot: number; name: string; inUse: boolean; members: SavedMember[] };

/** The saved teams there are, and how many fit */
export type SavedTeams = { slots: number; teams: SavedTeam[] };

/** The longest name of a saved team */
export const SAVED_TEAM_NAME_MAX = 20;
