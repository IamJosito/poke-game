import { TranslationKey } from '../i18n/translations';
import {
  ApiAbility,
  ApiChainLink,
  ApiEvolutionChain,
  ApiLanguageEntry,
  ApiPokemon,
  ApiPokemonSpecies,
  ApiSpriteSet,
} from '../models/pokeapi.model';
import {
  LocalizedText,
  PokemonDetail,
  PokemonType,
  SpriteGeneration,
  SpriteSet,
  StatName,
} from '../models/pokemon-detail.model';
import { toId } from './pokemon.transformer';

const FIRST_GENERATION_SIZE = 151;

type SpriteSource = {
  game: TranslationKey;
  generation: SpriteGeneration;
  pixelated?: boolean;
  pick: (sprites: ApiPokemon['sprites']) => ApiSpriteSet | undefined;
};

function other(key: string): SpriteSource['pick'] {
  return (sprites) => sprites.other?.[key];
}

function version(generation: SpriteGeneration, key: string): SpriteSource['pick'] {
  return (sprites) => sprites.versions?.[`generation-${generation}`]?.[key];
}

function pixelArt(game: TranslationKey, generation: SpriteGeneration, key: string): SpriteSource {
  return { game, generation, pixelated: true, pick: version(generation, key) };
}

function render(game: TranslationKey, generation: SpriteGeneration, key: string): SpriteSource {
  return { game, generation, pick: version(generation, key) };
}

/** Every set of images offered by the viewer, in the order it lists them */
const SPRITE_SOURCES: SpriteSource[] = [
  { game: 'games.officialArtwork', generation: 'modern', pick: other('official-artwork') },
  { game: 'games.home', generation: 'modern', pick: other('home') },
  { game: 'games.showdown', generation: 'modern', pixelated: true, pick: other('showdown') },
  pixelArt('games.redBlue', 'i', 'red-blue'),
  pixelArt('games.yellow', 'i', 'yellow'),
  pixelArt('games.gold', 'ii', 'gold'),
  pixelArt('games.silver', 'ii', 'silver'),
  pixelArt('games.crystal', 'ii', 'crystal'),
  pixelArt('games.rubySapphire', 'iii', 'ruby-sapphire'),
  pixelArt('games.emerald', 'iii', 'emerald'),
  pixelArt('games.fireRedLeafGreen', 'iii', 'firered-leafgreen'),
  pixelArt('games.diamondPearl', 'iv', 'diamond-pearl'),
  pixelArt('games.platinum', 'iv', 'platinum'),
  pixelArt('games.heartGoldSoulSilver', 'iv', 'heartgold-soulsilver'),
  pixelArt('games.blackWhite', 'v', 'black-white'),
  {
    game: 'games.blackWhiteAnimated',
    generation: 'v',
    pixelated: true,
    pick: (sprites) => version('v', 'black-white')(sprites)?.animated,
  },
  render('games.xy', 'vi', 'x-y'),
  render('games.omegaRubyAlphaSapphire', 'vi', 'omega-ruby-alpha-sapphire'),
  pixelArt('games.ultraSunUltraMoon', 'vii', 'ultra-sun-ultra-moon'),
  render('games.letsGo', 'vii', 'lets-go-pikachu-lets-go-eevee'),
  render('games.swordShield', 'viii', 'sword-shield'),
  render('games.brilliantDiamondShiningPearl', 'viii', 'brilliant-diamond-shining-pearl'),
  render('games.legendsArceus', 'viii', 'legends-arceus'),
  render('games.scarletViolet', 'ix', 'scarlet-violet'),
  render('games.legendsZa', 'ix', 'legends-za'),
];

export function toSpriteSets(sprites: ApiPokemon['sprites']): SpriteSet[] {
  return SPRITE_SOURCES.flatMap(({ game, generation, pixelated = false, pick }) => {
    const set = pick(sprites);
    // The oldest games come with a white background; the transparent version looks better
    const normal = set?.front_transparent ?? set?.front_default;
    if (!set || !normal) {
      return [];
    }
    return {
      game,
      generation,
      pixelated,
      normal,
      shiny: set.front_shiny_transparent ?? set.front_shiny ?? null,
      female: set.front_female ?? null,
      femaleShiny: set.front_shiny_female ?? null,
    };
  });
}

function inLanguage<T extends ApiLanguageEntry>(entries: T[], language: string): T | undefined {
  // The latest entry is the one of the most recent game
  return entries.filter((entry) => entry.language.name === language).at(-1);
}

/** English fills in for a missing translation */
function localized<T extends ApiLanguageEntry>(
  entries: T[],
  text: (entry: T) => string,
  fallback = '',
): LocalizedText {
  const english = inLanguage(entries, 'en');
  const spanish = inLanguage(entries, 'es');
  const en = english ? text(english) : fallback;
  return { en, es: spanish ? text(spanish) : en };
}

// Game texts carry the line and page breaks of their original screens, and soft hyphens
function cleanText(text: string): string {
  return text.replace(/­\s*/g, '').replace(/\s+/g, ' ').trim();
}

export function toEvolutionStages({ chain }: ApiEvolutionChain): number[][] {
  const stages: number[][] = [];
  let links: ApiChainLink[] = [chain];
  while (links.length) {
    const ids = links
      .map((link) => toId(link.species.url))
      .filter((id) => id <= FIRST_GENERATION_SIZE);
    if (ids.length) {
      stages.push(ids);
    }
    links = links.flatMap((link) => link.evolves_to);
  }
  return stages;
}

export function toPokemonDetail(
  pokemon: ApiPokemon,
  species: ApiPokemonSpecies,
  evolution: ApiEvolutionChain,
  abilities: ApiAbility[],
): PokemonDetail {
  return {
    id: pokemon.id,
    types: [...pokemon.types]
      .sort((a, b) => a.slot - b.slot)
      .map(({ type }) => type.name as PokemonType),
    genus: localized(species.genera, (entry) => entry.genus),
    description: localized(species.flavor_text_entries, (entry) => cleanText(entry.flavor_text)),
    heightMeters: pokemon.height / 10,
    weightKilograms: pokemon.weight / 10,
    abilities: pokemon.abilities.map(({ is_hidden }, index) => ({
      name: localized(abilities[index].names, (entry) => entry.name, abilities[index].name),
      hidden: is_hidden,
    })),
    stats: pokemon.stats.map(({ base_stat, stat }) => ({
      name: stat.name as StatName,
      value: base_stat,
    })),
    femaleRatio: species.gender_rate < 0 ? null : species.gender_rate / 8,
    captureRate: species.capture_rate,
    evolutionStages: toEvolutionStages(evolution),
    sprites: toSpriteSets(pokemon.sprites),
  };
}
