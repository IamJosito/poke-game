import { NamedApiResource, NamedApiResourceList } from '../models/pokeapi.model';
import { Pokemon } from '../models/pokemon.model';

const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

// Names that capitalizing the API identifier gets wrong
const SPECIAL_NAMES: Record<string, string> = {
  'nidoran-f': 'Nidoran♀',
  'nidoran-m': 'Nidoran♂',
  farfetchd: 'Farfetch’d',
  'mr-mime': 'Mr. Mime',
  'ho-oh': 'Ho-Oh',
  'mime-jr': 'Mime Jr.',
  'porygon-z': 'Porygon-Z',
};

export function toPokemonList(response: NamedApiResourceList): Pokemon[] {
  return response.results.map(toPokemon);
}

export function artworkUrl(id: number): string {
  return `${SPRITES_URL}/other/official-artwork/${id}.png`;
}

export function spriteUrl(id: number): string {
  return `${SPRITES_URL}/${id}.png`;
}

/** Front sprite in its shiny colours */
export function shinySpriteUrl(id: number): string {
  return `${SPRITES_URL}/shiny/${id}.png`;
}

/** Animated 32x32 menu icon (APNG), looking to the left */
export function menuIconUrl(id: number): string {
  return `${SPRITES_URL}/versions/generation-v/icons/animated/${id}.png`;
}

function toPokemon({ name, url }: NamedApiResource): Pokemon {
  const id = toId(url);

  return {
    id,
    name,
    displayName: SPECIAL_NAMES[name] ?? capitalize(name),
    artworkUrl: artworkUrl(id),
    spriteUrl: spriteUrl(id),
  };
}

// API resources have no id field, only a URL ending in `/{id}/`
export function toId(url: string): number {
  const match = url.match(/\/(\d+)\/?$/);

  if (!match) {
    throw new Error(`Pokémon URL without id: ${url}`);
  }

  return Number(match[1]);
}

function capitalize(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
