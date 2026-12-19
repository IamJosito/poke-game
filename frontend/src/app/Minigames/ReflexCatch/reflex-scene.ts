import { PokemonType } from '../../models/pokemon-detail.model';
import { Habitat, habitatOf } from '../CircleCatch/habitat';

/** The colour at the foot of each drawing of the reflex minigame, shown while it loads */
const GROUNDS: Record<Habitat, string> = {
  meadow: '#245c34',
  cave: '#221a2e',
  volcano: '#241114',
  sea: '#0a2f55',
  snow: '#cfe3f4',
};

/** Particles thrown by a tap in each habitat */
const SPARKS: Record<Habitat, string[]> = {
  meadow: ['#8ed15c', '#f6e58d', '#ffffff'],
  cave: ['#c9b6e4', '#9b8bb4', '#ffffff'],
  volcano: ['#ffb25c', '#ff6b4a', '#ffffff'],
  sea: ['#bfe9ff', '#ffffff', '#7fd3ff'],
  snow: ['#bfe9ff', '#e3f2ff', '#ffffff'],
};

function scenePath(habitat: Habitat): string {
  return `assets/backgrounds/reflex/${habitat}.svg`;
}

/** Every drawing, to download them ahead of time */
export const REFLEX_IMAGES = (Object.keys(GROUNDS) as Habitat[]).map(scenePath);

/** Where a Pokémon of these types hides: its drawing and the colour under it */
export function reflexScene(types: readonly PokemonType[]) {
  const habitat = habitatOf(types);
  return {
    habitat,
    image: `url("${scenePath(habitat)}")`,
    ground: GROUNDS[habitat],
    sparks: SPARKS[habitat],
  };
}
