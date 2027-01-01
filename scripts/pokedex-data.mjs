// Downloads from PokeAPI what the backend needs to know about the species of the game, with every
// move of the main games, and writes it to backend/src/main/resources/pokedex/: pokedex.json and, what
// each species can be taught, learnable-moves.json. Run it with `node scripts/pokedex-data.mjs` and,
// after it, `node scripts/pokedex-catalog.mjs` for the frontend. How many species there are, the first
// ones of the National Pokédex, is only written in species-limit.json: to turn on more, change it there
// and run these two, `node scripts/held-items.mjs` and `node scripts/sprite-boxes.mjs`.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://pokeapi.co/api/v2';
/** The species of the game, from the first one of the National Pokédex */
const { species: SPECIES } = JSON.parse(
  await readFile(new URL('./species-limit.json', import.meta.url), 'utf8'),
);
const NATURES = 25;
const GROWTH_RATES = 6;
const PARALLEL = 8;
const OUTPUT = fileURLToPath(
  new URL('../backend/src/main/resources/pokedex/pokedex.json', import.meta.url),
);
const LEARNABLE_OUTPUT = fileURLToPath(
  new URL('../backend/src/main/resources/pokedex/learnable-moves.json', import.meta.url),
);
/** Moves of the main games, without Struggle, the Z-Moves, the Max Moves nor those of Shadow Pokémon */
const MOVES = 847;
const STRUGGLE = 165;
/** The numbers of the Z-Moves and the Max Moves in PokeAPI; those of Shadow Pokémon go from 10001 */
const LEFT_OUT_MOVES = [
  [622, 658],
  [695, 703],
  [719, 719],
  [723, 728],
  [743, 743],
  [757, 774],
  [10001, Infinity],
];
/** Games that are not of the main series, or where moves are learnt in another way */
const LEFT_OUT_GAMES = /^(legends-.*|mega-dimension|colosseum|xd|champions)$/;
/** The ways of learning a move that ask for no level, the one told first when there are several */
const FREE_METHODS = ['machine', 'tutor', 'egg'];
const PREFERRED_GAME = 'scarlet-violet';
// PokeAPI has no detailed effect in Spanish, so those are our own translations of the English ones
const SPANISH_EFFECTS = JSON.parse(
  await readFile(new URL('./ability-effects.es.json', import.meta.url), 'utf8'),
);
// The descriptions, written by us in both languages, of the moves PokeAPI has none of or whose own is
// that of an older game
const MOVE_TEXTS = JSON.parse(await readFile(new URL('./move-texts.json', import.meta.url), 'utf8'));
// The effects of the moves PokeAPI has no detail of, or has them wrong, by hand and like those of
// `effectOf`; empty when the rules of the battle need nothing from here. Twineedle and Double Iron
// Bash may poison or make flinch on each of their two hits and the battle draws once by move, so
// theirs is the chance of the two together. A move missing here too is marked with `effectMissing`,
// and a test of the backend keeps it disabled
const MOVE_EFFECTS = JSON.parse(
  await readFile(new URL('./move-effects.json', import.meta.url), 'utf8'),
);
// Other values for some moves: no power nor accuracy where PokeAPI has a 0 for those that have none,
// the highest power of those that depend on friendship, which the game does not have, the type of
// Hidden Power with every individual value at its most, and who some moves reach
const MOVE_NUMBERS = JSON.parse(
  await readFile(new URL('./move-numbers.json', import.meta.url), 'utf8'),
);
// Smeargle only learns Sketch, which keeps for good any move it has seen, and that move is disabled here. So
// it is taught any move but those Sketch can never keep, or that only work for another species, and the wild
// ones know, by level, a few chosen by hand
const SKETCH = 'sketch';
const SKETCHED = JSON.parse(
  await readFile(new URL('./sketch-moves.json', import.meta.url), 'utf8'),
);
// Text PokeAPI repeats for the moves a game left out, which describes nothing. That of a move that
// cannot be used twice in a row is a real one
const MISSING_TEXT =
  /can.?t be used(?! twice)|no se puede (usar|utilizar)|no puede usarse(?! dos veces)/i;

// Stones do nothing in this game, but Murkrow does become Honchkrow, as if its stone were one more of the
// conditions the game has not
const HONCHKROW = 430;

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
 * left out, and the only table PokeAPI has (Forewarn) becomes one line per row. An ability without
 * its text is told at the end, and a test of the backend fails until it has it.
 */
function effects(entries, id) {
  const en = entries
    .find((entry) => entry.language.name === 'en')
    ?.effect.split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line && !/^(overworld:|power \||-+:)/i.test(line))
    .map((line) => line.replace(/^(\d+) \| /, '$1: '))
    .join('\n');
  return { es: SPANISH_EFFECTS[id] ?? null, en: en || null };
}

/** How the species evolves from another one of the game, or null */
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
  // Manaphy hatches Phione, which PokeAPI has as an evolution with no way of evolving
  if (!found?.from || found.from > SPECIES || !found.details.length) {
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
  // On going up a level with something this game has not: a place, a move, an item, the time of the day...
  const byCondition =
    id === HONCHKROW || found.details.some((detail) => detail.trigger.name === 'level-up');
  // What Nincada leaves behind when it evolves
  const byShedding = found.details.some((detail) => detail.trigger.name === 'shed');
  const ways = [
    ['happiness', byHappiness],
    ['trade', byTrade],
    ['condition', byCondition],
    ['shed', byShedding],
  ];
  const trigger = ways.find(([, applies]) => applies)?.[0] ?? 'other';
  return { from: found.from, trigger, level: null };
}

/**
 * Whether the species evolves in some official game, also into one that is not in this one. The
 * evolutions that ask for another form, as those of the Mr. Mime and the Farfetch'd of Galar, are
 * not of the species.
 */
function evolves(chain, id) {
  if (idOf(chain.species) !== id) {
    return chain.evolves_to.some((next) => evolves(next, id));
  }
  return chain.evolves_to.some(({ evolution_details: details }) =>
    // The number of the usual form is that of the species
    details.some(({ required_pokemon_form: form }) => !form || idOf(form) === id),
  );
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
  if (moves.every(({ id }) => id === SKETCH)) {
    return {
      learnsetGame: game,
      moves: Object.entries(SKETCHED.level).map(([id, level]) => ({ id, level })),
    };
  }
  return { learnsetGame: game, moves };
}

/** The numbers of what the species evolves from, of any generation, from the first one of its line */
function preEvolutionsOf(chain, id) {
  if (idOf(chain.species) === id) {
    return [];
  }
  for (const next of chain.evolves_to) {
    const line = preEvolutionsOf(next, id);
    if (line) {
      return [idOf(chain.species), ...line];
    }
  }
  return null;
}

/** The egg moves of what the species evolves from, which it keeps on evolving */
async function inheritedEggMovesOf(id) {
  const info = await get(`pokemon-species/${id}`);
  const { chain } = await get(info.evolution_chain.url);
  const line = await each(preEvolutionsOf(chain, id), (from) => get(`pokemon/${from}`));
  return new Set(
    line
      .flatMap((pokemon) => pokemon.moves)
      .filter(({ version_group_details: details }) =>
        details.some(
          ({ move_learn_method: method, version_group: game }) =>
            method.name === 'egg' && !LEFT_OUT_GAMES.test(game.name),
        ),
      )
      .map(({ move }) => move.name),
  );
}

/**
 * Every move the species learns in any of the main games. By level, at the one of the newest game
 * that has it, 0 being on evolving; and by TM, tutor or as an egg move, which ask for no level. The
 * egg moves are also those of what it evolves from, as PokeAPI only gives them to what hatches.
 * Each move is only in the way that allows it before, so by level only from the start or when there
 * is no other.
 */
async function learnableOf(pokemon) {
  const learnable = { level: {}, machine: [], tutor: [], egg: [] };
  const inherited = await inheritedEggMovesOf(pokemon.id);
  const own = new Set(pokemon.moves.map(({ move }) => move.name));
  const onlyInherited = [...inherited]
    .filter((name) => !own.has(name))
    .map((name) => ({ move: { name }, version_group_details: [] }));
  for (const { move, version_group_details: details } of [...pokemon.moves, ...onlyInherited]) {
    const main = details.filter(({ version_group: game }) => !LEFT_OUT_GAMES.test(game.name));
    const byLevel = await each(
      main.filter((detail) => detail.move_learn_method.name === 'level-up'),
      async (detail) => ({
        level: detail.level_learned_at,
        game: (await get(`version-group/${detail.version_group.name}`)).order,
      }),
    );
    const newest = Math.max(...byLevel.map(({ game }) => game));
    const levels = byLevel.filter(({ game }) => game === newest).map(({ level }) => level);
    const level = levels.includes(1) ? 1 : Math.min(...levels);
    const free = FREE_METHODS.find(
      (method) =>
        main.some((detail) => detail.move_learn_method.name === method) ||
        (method === 'egg' && inherited.has(move.name)),
    );
    if (levels.length && (level <= 1 || !free)) {
      learnable.level[move.name] = level;
    } else if (free) {
      learnable[free].push(move.name);
    }
  }
  const byName = ([a], [b]) => a.localeCompare(b);
  return {
    level: Object.fromEntries(
      Object.entries(learnable.level).sort((a, b) => a[1] - b[1] || byName(a, b)),
    ),
    machine: learnable.machine.sort(),
    tutor: learnable.tutor.sort(),
    egg: learnable.egg.sort(),
  };
}

const learnable = await each(range(SPECIES), async (id) => ({
  id,
  ...(await learnableOf(await get(`pokemon/${id}`))),
}));

const species = await each(range(SPECIES), async (id) => {
  const [pokemon, info] = await Promise.all([get(`pokemon/${id}`), get(`pokemon-species/${id}`)]);
  const { chain } = await get(info.evolution_chain.url);
  return {
    id,
    // That of the species, as the one of the Pokémon may bring its form, like that of deoxys-normal
    name: info.name,
    types: pokemon.types.sort((a, b) => a.slot - b.slot).map(({ type }) => type.name),
    baseStats: Object.fromEntries(
      pokemon.stats.map(({ stat, base_stat: value }) => [camel(stat.name), value]),
    ),
    captureRate: info.capture_rate,
    // Only those that are, legendary or mythical
    ...((info.is_legendary || info.is_mythical) && { legendary: true }),
    // Only the babies, which hatch and evolve sooner than the rest
    ...(info.is_baby && { baby: true }),
    baseExperience: pokemon.base_experience,
    // In hectograms
    weight: pokemon.weight,
    genderRate: info.gender_rate,
    growthRate: info.growth_rate.name,
    // For the daycare: who it breeds with, and the cycles its egg takes to hatch in the official games
    eggGroups: info.egg_groups.map(({ name }) => name),
    hatchCounter: info.hatch_counter,
    evolution: evolutionOf(chain, id),
    ...(evolves(chain, id) && { evolves: true }),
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

const moveIds = (await get('move?limit=2000')).results
  .filter((move) => {
    const number = idOf(move);
    return (
      number !== STRUGGLE &&
      !LEFT_OUT_MOVES.some(([first, last]) => number >= first && number <= last)
    );
  })
  .map((move) => move.name)
  .sort();
if (moveIds.length !== MOVES) {
  throw new Error(`${moveIds.length} moves instead of ${MOVES}`);
}
const known = new Set(moveIds);
for (const { level } of learnable.filter(({ level }) => SKETCH in level)) {
  delete level[SKETCH];
  for (const id of moveIds.filter((move) => !SKETCHED.never.includes(move))) {
    level[id] = 1;
  }
}
for (const { id, level, machine, tutor, egg } of learnable) {
  const unknown = [...Object.keys(level), ...machine, ...tutor, ...egg].find(
    (move) => !known.has(move),
  );
  if (unknown) {
    throw new Error(`${id} learns ${unknown}, which is not a move of the main games`);
  }
}
const moves = await each(moveIds, async (id) => {
  const move = await get(`move/${id}`);
  const description = MOVE_TEXTS[id] ?? descriptions(move.flavor_text_entries);
  if (!description.es || !description.en) {
    throw new Error(`No description for the move ${id}`);
  }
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
    ...MOVE_NUMBERS[id],
    effect: MOVE_EFFECTS[id] ?? effectOf(move),
    ...(!move.meta && !MOVE_EFFECTS[id] && { effectMissing: true }),
    description,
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
const untold = abilities.filter(({ effect }) => !effect.es || !effect.en).map(({ id }) => id);
if (untold.length) {
  console.warn(`Without effect in some language, for ability-effects.es.json: ${untold.join(', ')}`);
}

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
await writeFile(LEARNABLE_OUTPUT, `${list(learnable)}\n`);
console.log(`Written ${LEARNABLE_OUTPUT}`);
