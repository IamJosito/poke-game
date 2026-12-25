import { TrainingRequest } from './training.model';

/** How many Pokémon a team for the even battles has */
export const FRIEND_TEAM_SIZE = 3;

/** The level all of them fight at */
export const FRIEND_TEAM_LEVEL = 50;

/** A Pokémon of a team: any species and item, had or not, set up as in the training zone */
export type TeamPokemon = TrainingRequest & {
  pokemonId: number;
  shiny: boolean;
  /** Nobody else in the team holds the same one */
  heldItem: string | null;
};

/** A saved team; the app names it after its first Pokémon */
export type FriendTeam = { id: number; pokemon: TeamPokemon[] };

/** Answer of `GET /api/friends/teams`, the oldest first */
export type FriendTeamList = {
  teams: FriendTeam[];
  /** How many teams anyone can save */
  limit: number;
};
