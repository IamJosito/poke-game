import { PokemonType } from '../../models/pokemon-detail.model';

/** The landscapes behind the capture minigame, with their drawings in `public/` */
export type Habitat = 'meadow' | 'cave' | 'volcano' | 'sea' | 'snow';

const HABITATS: Record<PokemonType, Habitat> = {
  normal: 'meadow',
  grass: 'meadow',
  bug: 'meadow',
  electric: 'meadow',
  flying: 'meadow',
  fairy: 'meadow',
  psychic: 'meadow',
  steel: 'cave',
  rock: 'cave',
  ground: 'cave',
  fighting: 'cave',
  poison: 'cave',
  ghost: 'cave',
  dark: 'cave',
  dragon: 'cave',
  fire: 'volcano',
  water: 'sea',
  ice: 'snow',
};

/** The first type of a species decides where it lives; the meadow until it is known */
export function habitatOf(types: readonly PokemonType[]): Habitat {
  return types.length ? HABITATS[types[0]] : 'meadow';
}

/** Value of `background-image` for a landscape */
export function habitatImage(habitat: Habitat): string {
  return `url("assets/backgrounds/${habitat}.svg")`;
}
