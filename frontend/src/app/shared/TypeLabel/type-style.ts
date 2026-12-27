import { PokemonType } from '../../models/pokemon-detail.model';

const ICONS_URL =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/types/generation-ix/scarlet-violet/small';

/** The number each type has in PokeAPI, which names its icon, and the colour behind it */
const TYPE_STYLES: Record<PokemonType, { id: number; color: string }> = {
  normal: { id: 1, color: '#9fa19f' },
  fighting: { id: 2, color: '#ff8000' },
  flying: { id: 3, color: '#81b9ef' },
  poison: { id: 4, color: '#9141cb' },
  ground: { id: 5, color: '#915121' },
  rock: { id: 6, color: '#afa981' },
  bug: { id: 7, color: '#91a119' },
  ghost: { id: 8, color: '#704170' },
  steel: { id: 9, color: '#60a1b8' },
  fire: { id: 10, color: '#e62829' },
  water: { id: 11, color: '#2980ef' },
  grass: { id: 12, color: '#3fa129' },
  electric: { id: 13, color: '#fac000' },
  psychic: { id: 14, color: '#ef4179' },
  ice: { id: 15, color: '#3fd8ff' },
  dragon: { id: 16, color: '#5060e1' },
  dark: { id: 17, color: '#50413f' },
  fairy: { id: 18, color: '#ef70ef' },
};

export const POKEMON_TYPES = Object.keys(TYPE_STYLES) as PokemonType[];

/** The symbol of a type as Scarlet and Violet draw it, on a square of its colour */
export function typeIconUrl(type: PokemonType): string {
  return `${ICONS_URL}/${TYPE_STYLES[type].id}.png`;
}

/** Exactly the colour behind the symbol, so a label carries on from its icon */
export function typeColor(type: PokemonType): string {
  return TYPE_STYLES[type].color;
}

/** The colour of a rival by the type of their team: with several, that of the league */
export function rivalColor(type: PokemonType | null): string {
  return type ? typeColor(type) : 'var(--vio)';
}
