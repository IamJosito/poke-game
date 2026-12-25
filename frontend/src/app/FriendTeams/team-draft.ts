import { baseStatsOf, movesUpTo, PokedexCatalog } from '../catalog/pokedex-catalog';
import { statsAt } from '../Admin/GivePokemon/give-pokemon-stats';
import { StatValues } from '../models/capture.model';
import { FRIEND_TEAM_LEVEL, FRIEND_TEAM_SIZE, TeamPokemon } from '../models/friend-team.model';
import { PokemonType } from '../models/pokemon-detail.model';
import { MOVE_SLOTS, TRAINING_STATS } from '../models/training.model';
import { LanguageService } from '../services/language.service';
import { isChanged, isValid } from '../Training/training-draft';

/** The three places of a team, the ones without a Pokémon as null */
export type TeamDraft = readonly (TeamPokemon | null)[];

export const EMPTY_TEAM: TeamDraft = Array.from({ length: FRIEND_TEAM_SIZE }, () => null);

/** The nature of a Pokémon just chosen, which changes no stat */
const NEUTRAL_NATURE = 'hardy';

/** A Pokémon just chosen: no points, its first ability and the last moves it learns by its level */
export function newMember(catalog: PokedexCatalog, pokemonId: number): TeamPokemon {
  const levels = new Map(catalog.learnsets[pokemonId]);
  const moves = movesUpTo(catalog, pokemonId, FRIEND_TEAM_LEVEL)
    .sort((a, b) => levels.get(a)! - levels.get(b)!)
    .slice(-MOVE_SLOTS);
  return {
    pokemonId,
    shiny: false,
    points: TRAINING_STATS.map(() => 0),
    moves: Array.from({ length: MOVE_SLOTS }, (_, slot) => moves[slot] ?? null),
    nature: NEUTRAL_NATURE,
    ability: catalog.speciesAbilities[pokemonId][0],
    heldItem: null,
  };
}

/** Whether both are the same Pokémon with the same data */
function isSame(a: TeamPokemon | null, b: TeamPokemon | null): boolean {
  return a && b
    ? a.pokemonId === b.pokemonId &&
        a.shiny === b.shiny &&
        a.heldItem === b.heldItem &&
        !isChanged(a, b)
    : a === b;
}

export function isSameTeam(a: TeamDraft, b: TeamDraft): boolean {
  return a.every((member, index) => isSame(member, b[index]));
}

/** The Pokémon to save, or null while there are places left or something the API would refuse */
export function completeTeam(draft: TeamDraft): TeamPokemon[] | null {
  const team = draft.filter((member) => member !== null);
  return team.length === FRIEND_TEAM_SIZE && team.every(isValid) ? team : null;
}

/** The stats of a Pokémon of a team, as the server works them out in a battle */
export function teamStats(catalog: PokedexCatalog, member: TeamPokemon): StatValues {
  const nature = catalog.natures[member.nature];
  return statsAt(
    baseStatsOf(catalog, member.pokemonId),
    FRIEND_TEAM_LEVEL,
    member.points,
    nature?.up,
    nature?.down,
  );
}

/**
 * The name of each team, from the first type of its first Pokémon: «Fire team», and «Fire team 2»
 * for the next one of that type. The teams come as the species of their first Pokémon.
 */
export function teamNames(
  firsts: readonly number[],
  catalog: PokedexCatalog,
  language: LanguageService,
): string[] {
  const used = new Map<PokemonType, number>();
  return firsts.map((pokemonId) => {
    const [type] = catalog.species[pokemonId];
    const count = (used.get(type) ?? 0) + 1;
    used.set(type, count);
    const name = language.translate('teams.name', {
      type: language.translate(`types.${type}`).toLowerCase(),
    });
    const capitalised = name.charAt(0).toUpperCase() + name.slice(1);
    return count > 1 ? `${capitalised} ${count}` : capitalised;
  });
}
