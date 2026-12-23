// Downloads from PokeAPI what the backend needs to know about the first generation and writes it to
// backend/src/main/resources/pokedex/pokedex.json. Run it with `node scripts/pokedex-data.mjs`.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://pokeapi.co/api/v2';
const SPECIES = 151;
const NATURES = 25;
const GROWTH_RATES = 6;
const PARALLEL = 8;
const OUTPUT = fileURLToPath(
  new URL('../backend/src/main/resources/pokedex/pokedex.json', import.meta.url),
);
const PREFERRED_GAME = 'scarlet-violet';
// PokeAPI has no detailed effect in Spanish, so those are our own translations of the English ones
const SPANISH_EFFECTS = JSON.parse(
  await readFile(new URL('./ability-effects.es.json', import.meta.url), 'utf8'),
);
// Text PokeAPI repeats for the moves a game left out, which describes nothing
const MISSING_TEXT = /can.?t be used|no se puede (usar|utilizar)|no puede usarse/i;

const cache = new Map();

async function download(url, attempt = 1) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`${response.status} ${url}`);
    }
    return await response.json();
  } catch (error) {
    if (attempt >= 4) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    return download(url, attempt + 1);
  }
}

function get(path) {
  const url = path.startsWith('http') ? path : `${API}/${path}`;
  if (!cache.has(url)) {
    cache.set(url, download(url));
  }
  return cache.get(url);
}

/** `task` over every item, a few at a time, keeping the order */
async function each(items, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return results;
}

const range = (count) => Array.from({ length: count }, (_, index) => index + 1);
const idOf = (resource) => Number(resource.url.split('/').filter(Boolean).pop());
const camel = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

function names(entries, fallback) {
  const of = (language) => entries.find((entry) => entry.language.name === language)?.name;
  const en = of('en') ?? fallback;
  return { es: of('es') ?? en, en };
}

/** The newest description of each language, or null when there is none */
function descriptions(entries) {
  const of = (language) =>
    entries
      .filter((entry) => entry.language.name === language)
      .map((entry) => (entry.flavor_text ?? '').replace(/­\s*/g, '').replace(/\s+/g, ' ').trim())
      .filter((text) => text && !MISSING_TEXT.test(text))
      .at(-1) ?? null;
  return { es: of('es'), en: of('en') };
}

/**
 * What the ability does, in both languages, one paragraph per line. What it does outside battle is
 * left out, and the only table PokeAPI has (Forewarn) becomes one line per row.
 */
function effects(entries, id) {
  const en = entries
    .find((entry) => entry.language.name === 'en')
    ?.effect.split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line && !/^(overworld:|power \||-+:)/i.test(line))
    .map((line) => line.replace(/^(\d+) \| /, '$1: '))
    .join('\n');
  const es = SPANISH_EFFECTS[id];
  if (!en || !es) {
    throw new Error(`No effect for the ability ${id}`);
  }
  return { es, en };
}

/** How the species evolves from another one of the first generation, or null */
function evolutionOf(chain, id) {
  const find = (link, from) => {
    if (idOf(link.species) === id) {
      return { from, details: link.evolution_details };
    }
    for (const next of link.evolves_to) {
      const found = find(next, idOf(link.species));
      if (found) {
        return found;
      }
    }
    return null;
  };
  const found = find(chain, null);
  if (!found?.from || found.from > SPECIES) {
    return null;
  }
  const byLevel = found.details.find(
    (detail) => detail.trigger.name === 'level-up' && detail.min_level,
  );
  if (byLevel) {
    return { from: found.from, trigger: 'level', level: byLevel.min_level };
  }
  const byHappiness = found.details.some((detail) => detail.min_happiness);
  const byTrade = found.details.some((detail) => detail.trigger.name === 'trade');
  const trigger = byHappiness ? 'happiness' : byTrade ? 'trade' : 'other';
  return { from: found.from, trigger, level: null };
}

/**
 * The moves learnt by level in Scarlet and Violet, or else in the newest game that has the species.
 * The Legends games are left out, as they learn and use moves in another way.
 */
async function learnsetOf(pokemon) {
  const byGame = new Map();
  for (const { move, version_group_details: details } of pokemon.moves) {
    for (const detail of details) {
      const game = detail.version_group.name;
      if (detail.move_learn_method.name !== 'level-up' || game.startsWith('legends')) {
        continue;
      }
      if (!byGame.has(game)) {
        byGame.set(game, []);
      }
      byGame.get(game).push({
        id: move.name,
        level: detail.level_learned_at,
        order: detail.order ?? 0,
      });
    }
  }
  let game = PREFERRED_GAME;
  if (!byGame.has(game)) {
    const groups = await each([...byGame.keys()], (name) => get(`version-group/${name}`));
    game = groups.sort((a, b) => b.order - a.order)[0].name;
  }
  const moves = byGame
    .get(game)
    .sort((a, b) => a.level - b.level || a.order - b.order || a.id.localeCompare(b.id))
    .map(({ id, level }) => ({ id, level }));
  return { learnsetGame: game, moves };
}

const species = await each(range(SPECIES), async (id) => {
  const [pokemon, info] = await Promise.all([get(`pokemon/${id}`), get(`pokemon-species/${id}`)]);
  const { chain } = await get(info.evolution_chain.url);
  return {
    id,
    name: pokemon.name,
    types: pokemon.types.sort((a, b) => a.slot - b.slot).map(({ type }) => type.name),
    baseStats: Object.fromEntries(
      pokemon.stats.map(({ stat, base_stat: value }) => [camel(stat.name), value]),
    ),
    captureRate: info.capture_rate,
    baseExperience: pokemon.base_experience,
    // In hectograms
    weight: pokemon.weight,
    genderRate: info.gender_rate,
    growthRate: info.growth_rate.name,
    evolution: evolutionOf(chain, id),
    abilities: pokemon.abilities
      .sort((a, b) => a.slot - b.slot)
      .map(({ ability, is_hidden: hidden }) => ({ id: ability.name, hidden })),
    ...(await learnsetOf(pokemon)),
  };
});
console.log(`${species.length} species`);

/** What a move does besides its damage; whatever it does not do is left out */
function effectOf({ meta, stat_changes: changes }) {
  const effect = {
    category: meta?.category.name,
    ailment: meta?.ailment.name === 'none' ? null : meta?.ailment.name,
    ailmentChance: meta?.ailment_chance,
    critRate: meta?.crit_rate,
    minHits: meta?.min_hits,
    maxHits: meta?.max_hits,
    drain: meta?.drain,
    healing: meta?.healing,
    flinchChance: meta?.flinch_chance,
    statChance: meta?.stat_chance,
    statChanges: changes.map(({ stat, change }) => ({ stat: camel(stat.name), change })),
  };
  return Object.fromEntries(
    Object.entries(effect).filter(([, value]) => (Array.isArray(value) ? value.length : value)),
  );
}

const moveIds = [...new Set(species.flatMap(({ moves }) => moves.map((move) => move.id)))].sort();
const moves = await each(moveIds, async (id) => {
  const move = await get(`move/${id}`);
  return {
    id,
    name: names(move.names, id),
    type: move.type.name,
    damageClass: move.damage_class.name,
    power: move.power,
    accuracy: move.accuracy,
    pp: move.pp,
    priority: move.priority,
    target: move.target.name,
    effect: effectOf(move),
    description: descriptions(move.flavor_text_entries),
  };
});
console.log(`${moves.length} moves`);

const abilityIds = [
  ...new Set(species.flatMap(({ abilities }) => abilities.map((ability) => ability.id))),
].sort();
const abilities = await each(abilityIds, async (id) => {
  const ability = await get(`ability/${id}`);
  return {
    id,
    name: names(ability.names, id),
    description: descriptions(ability.flavor_text_entries),
    effect: effects(ability.effect_entries, id),
  };
});
console.log(`${abilities.length} abilities`);

const natures = await each(range(NATURES), async (number) => {
  const nature = await get(`nature/${number}`);
  const stat = (resource) => (resource ? camel(resource.name) : null);
  return {
    id: nature.name,
    name: names(nature.names, nature.name),
    increased: stat(nature.increased_stat),
    decreased: stat(nature.decreased_stat),
  };
});

/** The total experience each level needs, from level 1 to 100 */
const growthRates = {};
for (const { name, levels } of await each(range(GROWTH_RATES), (id) => get(`growth-rate/${id}`))) {
  growthRates[name] = levels.sort((a, b) => a.level - b.level).map((level) => level.experience);
}

// One record per line, so a change in the data shows as a short diff
const list = (items) => `[\n${items.map((item) => JSON.stringify(item)).join(',\n')}\n]`;
const json = `{
"species": ${list(species)},
"moves": ${list(moves)},
"abilities": ${list(abilities)},
"natures": ${list(natures)},
"growthRates": ${JSON.stringify(growthRates)}
}
`;
await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, json);
console.log(`Written ${OUTPUT}`);
