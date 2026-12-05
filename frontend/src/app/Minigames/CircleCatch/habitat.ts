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

/** The first type of a species decides where it lives; the meadow until one is met */
export function habitatOf(types: readonly PokemonType[]): Habitat {
  return types.length ? HABITATS[types[0]] : 'meadow';
}

/** The colour at the foot of each drawing, which carries on where it ends */
const GROUNDS: Record<Habitat, string> = {
  meadow: '#4f9f45',
  cave: '#473736',
  volcano: '#2f1a1b',
  sea: '#e2bd72',
  snow: '#e4f2fc',
};

export function habitatGround(habitat: Habitat): string {
  return GROUNDS[habitat];
}

function habitatPath(habitat: Habitat): string {
  return `assets/backgrounds/${habitat}.svg`;
}

/** Every drawing, to download them ahead of time */
export const HABITAT_IMAGES = [...new Set(Object.values(HABITATS))].map(habitatPath);

/** Value of `background-image` for a landscape */
export function habitatImage(habitat: Habitat): string {
  return `url("${habitatPath(habitat)}")`;
}
