import { HttpTestingController } from '@angular/common/http/testing';
import {
  ApiAbility,
  ApiEvolutionChain,
  ApiPokemon,
  ApiPokemonSpecies,
  ApiSpriteSet,
} from '../models/pokeapi.model';
import { POKEMON_URL, SPECIES_URL } from '../services/pokemon-detail.service';

const API = 'https://pokeapi.co/api/v2';
export const CHAIN_URL = `${API}/evolution-chain/10/`;
export const ABILITY_URLS = [`${API}/ability/9/`, `${API}/ability/31/`];

function resource(kind: string, name: string, id: number) {
  return { name, url: `${API}/${kind}/${id}/` };
}

function language(name: string) {
  return { name, url: `${API}/language/${name}/` };
}

/** A set with every image, whose addresses start with `name` */
function fullSet(name: string): ApiSpriteSet {
  return {
    front_default: `https://sprites.test/${name}.png`,
    front_shiny: `https://sprites.test/${name}-shiny.png`,
    front_female: `https://sprites.test/${name}-female.png`,
    front_shiny_female: `https://sprites.test/${name}-female-shiny.png`,
  };
}

export function apiPokemon(): ApiPokemon {
  return {
    id: 25,
    height: 4,
    weight: 60,
    types: [{ slot: 1, type: resource('type', 'electric', 13) }],
    abilities: [
      { is_hidden: false, ability: resource('ability', 'static', 9) },
      { is_hidden: true, ability: resource('ability', 'lightning-rod', 31) },
    ],
    stats: [
      { base_stat: 35, stat: resource('stat', 'hp', 1) },
      { base_stat: 90, stat: resource('stat', 'speed', 6) },
    ],
    sprites: {
      other: { 'official-artwork': { front_default: 'https://sprites.test/artwork.png' } },
      versions: {
        'generation-i': {
          'red-blue': {
            front_default: 'https://sprites.test/red.png',
            front_transparent: 'https://sprites.test/red-transparent.png',
          },
        },
        'generation-iv': { platinum: fullSet('platinum') },
        'generation-v': {
          'black-white': { ...fullSet('black'), animated: fullSet('black-animated') },
        },
        'generation-ix': { 'scarlet-violet': { front_default: null } },
      },
    },
  };
}

export function apiSpecies(genderRate = 4): ApiPokemonSpecies {
  return {
    gender_rate: genderRate,
    capture_rate: 190,
    genera: [
      { genus: 'Mouse Pokémon', language: language('en') },
      { genus: 'Pokémon Ratón', language: language('es') },
    ],
    flavor_text_entries: [
      { flavor_text: 'An old text.', language: language('en') },
      { flavor_text: 'It stores\nelectricity\fin its cheeks.', language: language('en') },
      { flavor_text: 'Almacena electri­\ncidad.', language: language('es') },
    ],
    evolution_chain: { url: CHAIN_URL },
  };
}

/** The first stage is not in the game, like a baby of a generation still off; 1 evolves into 2 or 3 */
export function apiEvolutionChain(): ApiEvolutionChain {
  const link = (
    id: number,
    ...evolvesTo: ApiEvolutionChain['chain'][]
  ): ApiEvolutionChain['chain'] => ({
    species: resource('pokemon-species', `pokemon${id}`, id),
    evolution_details: [{}],
    evolves_to: evolvesTo,
  });
  return { chain: link(999999, link(1, link(2), link(3))) };
}

export function apiAbilities(): ApiAbility[] {
  return [
    {
      name: 'static',
      names: [
        { name: 'Static', language: language('en') },
        { name: 'Electricidad Estática', language: language('es') },
      ],
    },
    { name: 'lightning-rod', names: [] },
  ];
}

/** Answers every request made for the details of a Pokémon */
export function flushPokemonDetail(http: HttpTestingController, id: number): void {
  http.expectOne(`${POKEMON_URL}/${id}`).flush(apiPokemon());
  http.expectOne(`${SPECIES_URL}/${id}`).flush(apiSpecies());
  http.expectOne(CHAIN_URL).flush(apiEvolutionChain());
  apiAbilities().forEach((ability, index) => http.expectOne(ABILITY_URLS[index]).flush(ability));
}
