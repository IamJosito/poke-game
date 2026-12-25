import { HttpTestingController } from '@angular/common/http/testing';
import { FriendTeam, TeamPokemon } from '../models/friend-team.model';
import { FRIEND_TEAMS_URL } from '../services/friend-team.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { pokemonListResponse } from './pokemon';

/** A Pokémon of a team with nothing special but what [data] says */
export function teamPokemon(data: Partial<TeamPokemon> & { pokemonId: number }): TeamPokemon {
  return {
    shiny: false,
    nature: 'hardy',
    ability: 'overgrow',
    points: [0, 0, 0, 0, 0, 0],
    moves: ['tackle', null, null, null],
    heldItem: null,
    ...data,
  };
}

export const CHARIZARD = teamPokemon({
  pokemonId: 6,
  shiny: true,
  nature: 'modest',
  ability: 'blaze',
  points: [2, 0, 0, 32, 0, 28],
  moves: ['flamethrower', 'air-slash', null, null],
  heldItem: 'life-orb',
});

/** Named after Charizard: «Fire team» */
export const FIRE_TEAM: FriendTeam = {
  id: 1,
  pokemon: [CHARIZARD, teamPokemon({ pokemonId: 1 }), teamPokemon({ pokemonId: 2 })],
};
/** «Grass team» */
export const GRASS_TEAM: FriendTeam = {
  id: 2,
  pokemon: [teamPokemon({ pokemonId: 3 }), CHARIZARD, teamPokemon({ pokemonId: 1 })],
};

const NAMES = [
  'bulbasaur',
  'ivysaur',
  'venusaur',
  'charmander',
  'charmeleon',
  'charizard',
  'squirtle',
  'wartortle',
  'blastoise',
];

/** Answers with the names of the first nine species, which the page asks for on its own */
export function flushSpecies(http: HttpTestingController): void {
  http
    .match(FIRST_GENERATION_URL)
    .forEach((request) => request.flush(pokemonListResponse(...NAMES)));
}

export function flushTeams(http: HttpTestingController, teams: FriendTeam[]): void {
  http.expectOne(FRIEND_TEAMS_URL).flush({ teams, limit: 8 });
}
