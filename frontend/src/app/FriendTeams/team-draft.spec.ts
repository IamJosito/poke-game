import { TestBed } from '@angular/core/testing';
import { loadWholeCatalog } from '../testing/catalog';
import { LanguageService } from '../services/language.service';
import { CHARIZARD, FIRE_TEAM, teamPokemon } from '../testing/friend-teams';
import {
  completeTeam,
  EMPTY_TEAM,
  isSameTeam,
  newMember,
  teamNames,
  teamStats,
} from './team-draft';

describe('team draft', () => {
  it('starts a Pokémon with the last moves it learns by level 50 and nothing trained', async () => {
    const catalog = await loadWholeCatalog();

    expect(newMember(catalog, 6)).toMatchSnapshot();
    // Ditto learns one move alone
    expect(newMember(catalog, 132).moves).toEqual(['transform', null, null, null]);
    for (const id of Object.keys(catalog.species)) {
      expect(newMember(catalog, Number(id)).moves[0], id).not.toBeNull();
    }
  });

  it('works out the stats of level 50 as the server does', async () => {
    const catalog = await loadWholeCatalog();

    expect(teamStats(catalog, CHARIZARD)).toEqual({
      hp: 155,
      attack: 93,
      defense: 98,
      specialAttack: 177,
      specialDefense: 105,
      speed: 148,
    });
  });

  it('numbers the teams of the same type, in the language of the player', async () => {
    const catalog = await loadWholeCatalog();
    const language = TestBed.inject(LanguageService);

    // Charizard, Bulbasaur, Charmander, Snorlax and Vulpix
    expect(teamNames([6, 1, 4, 143, 37], catalog.species, language)).toEqual([
      'Fire team',
      'Grass team',
      'Fire team 2',
      'Normal team',
      'Fire team 3',
    ]);
  });

  it('is only complete with three Pokémon the API would take', () => {
    const [first, second, third] = FIRE_TEAM.pokemon;

    expect(completeTeam(EMPTY_TEAM)).toBeNull();
    expect(completeTeam([first, null, third])).toBeNull();
    expect(completeTeam([first, second, { ...third, moves: [null, null, null, null] }])).toBeNull();
    expect(completeTeam([first, second, third])).toEqual(FIRE_TEAM.pokemon);
  });

  it('tells a team from another by anything of its Pokémon', () => {
    const [first, second, third] = FIRE_TEAM.pokemon;

    expect(isSameTeam(FIRE_TEAM.pokemon, [{ ...first }, second, third])).toBe(true);
    expect(isSameTeam(FIRE_TEAM.pokemon, [{ ...first, shiny: false }, second, third])).toBe(false);
    expect(isSameTeam(FIRE_TEAM.pokemon, [{ ...first, heldItem: null }, second, third])).toBe(
      false,
    );
    expect(isSameTeam(FIRE_TEAM.pokemon, [first, second, teamPokemon({ pokemonId: 9 })])).toBe(
      false,
    );
    expect(isSameTeam(FIRE_TEAM.pokemon, [first, second, null])).toBe(false);
    expect(isSameTeam(EMPTY_TEAM, [null, null, null])).toBe(true);
  });
});
