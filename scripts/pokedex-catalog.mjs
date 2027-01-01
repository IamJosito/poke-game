// Writes what the frontend shows of the Pokédex, in Spanish and English, from that of the backend. It
// comes in parts, so each screen downloads only what it needs (see pokedex-catalog.ts):
// - species.json: how many species there are, the legendary ones and the capture rates.
// - species-types.json: the types of every species.
// - breeding.json: what the daycare needs of every species: egg groups, hatch cycles, whether it is a
//   baby and the first stage of its line.
// - common.json: the natures with the stat they raise and lower, the abilities and the moves with their
//   type, class, power, accuracy, PP and description. The moves nobody can have yet are left out.
// - generations/<number>.json: the base stats of the species of a generation, the abilities they can
//   have and what they learn, by level and in any other way. generations.json, written by hand, says
//   which species each generation has: a new one only needs its line there.
// Run it with `node scripts/pokedex-catalog.mjs` after `scripts/pokedex-data.mjs`, and whenever
// `disabled-moves.json` changes; then format the result in `frontend/` with
// `npx prettier --write "src/app/catalog/{breeding,common,species,species-types,generations/*}.json"`.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { splitByGeneration } from "./generations.mjs";

const INPUT = fileURLToPath(
  new URL(
    "../backend/src/main/resources/pokedex/pokedex.json",
    import.meta.url,
  ),
);
// Moves nobody learns, as the battles cannot play them
const DISABLED = fileURLToPath(
  new URL(
    "../backend/src/main/resources/pokedex/disabled-moves.json",
    import.meta.url,
  ),
);
const LEARNABLE = fileURLToPath(
  new URL(
    "../backend/src/main/resources/pokedex/learnable-moves.json",
    import.meta.url,
  ),
);
const OUTPUT = new URL("../frontend/src/app/catalog/", import.meta.url);

async function write(name, data) {
  const file = fileURLToPath(new URL(name, OUTPUT));
  await writeFile(file, `${JSON.stringify(data)}\n`);
  console.log(`Wrote ${file}`);
}

const generations = JSON.parse(
  await readFile(new URL("generations.json", OUTPUT), "utf8"),
);
const pokedex = JSON.parse(await readFile(INPUT, "utf8"));

const disabled = new Set(JSON.parse(await readFile(DISABLED, "utf8")));
const enabled = (id) => !disabled.has(id);
const learnable = JSON.parse(await readFile(LEARNABLE, "utf8"));
// A Pokémon may have been given one of these before it was disabled, so its name is still needed
const byLevel = new Set(
  pokedex.species.flatMap(({ moves }) => moves.map(({ id }) => id)),
);

await write(
  "species-types.json",
  Object.fromEntries(pokedex.species.map(({ id, types }) => [id, types])),
);

const speciesById = new Map(pokedex.species.map((entry) => [entry.id, entry]));
const firstStage = (id) => {
  const from = speciesById.get(id).evolution?.from;
  return from ? firstStage(from) : id;
};

await write(
  "breeding.json",
  Object.fromEntries(
    pokedex.species.map(({ id, eggGroups, hatchCounter, baby }) => [
      id,
      {
        groups: eggGroups,
        cycles: hatchCounter,
        ...(baby && { baby }),
        ...(firstStage(id) !== id && { first: firstStage(id) }),
      },
    ]),
  ),
);

await write("common.json", {
  natures: Object.fromEntries(
    pokedex.natures.map(({ id, name, increased, decreased }) => [
      id,
      { es: name.es, en: name.en, up: increased, down: decreased },
    ]),
  ),
  abilities: Object.fromEntries(
    pokedex.abilities.map(({ id, name, description, effect }) => [
      id,
      { es: name.es, en: name.en, desc: description, effect },
    ]),
  ),
  moves: Object.fromEntries(
    pokedex.moves
      .filter(({ id }) => enabled(id) || byLevel.has(id))
      .map(
        ({ id, name, type, damageClass, power, accuracy, pp, description }) => [
          id,
          {
            es: name.es,
            en: name.en,
            type,
            cls: damageClass,
            power,
            accuracy,
            pp,
            desc: description,
          },
        ],
      ),
  ),
});

/** What only the species of [own] need */
const speciesData = (own) => ({
  // HP, attack, defense, special attack, special defense and speed
  baseStats: Object.fromEntries(
    own.map(({ id, baseStats }) => [
      id,
      [
        baseStats.hp,
        baseStats.attack,
        baseStats.defense,
        baseStats.specialAttack,
        baseStats.specialDefense,
        baseStats.speed,
      ],
    ]),
  ),
  // The abilities each species can have, the hidden one last
  speciesAbilities: Object.fromEntries(
    own.map(({ id, abilities }) => [
      id,
      [...abilities].sort((a, b) => a.hidden - b.hidden).map(({ id }) => id),
    ]),
  ),
  // What each species learns by level in its newest game: [move, level] pairs, in the order of the
  // Pokédex. The Pokémon just generated have the last ones
  learnsets: Object.fromEntries(
    own.map(({ id, moves }) => [
      id,
      moves
        .filter((move) => enabled(move.id))
        .map((move) => [move.id, move.level]),
    ]),
  ),
  // What each species can be taught: the level each move asks for, and those that ask for none
  learnable: Object.fromEntries(
    learnable
      .filter(({ id }) => own.some((species) => species.id === id))
      .map(({ id, level, machine, tutor, egg }) => [
        id,
        {
          level: Object.fromEntries(
            Object.entries(level).filter(([move]) => enabled(move)),
          ),
          machine: machine.filter(enabled),
          tutor: tutor.filter(enabled),
          egg: egg.filter(enabled),
        },
      ]),
  ),
});

// The folder has only what is written here: with fewer species, no generation is left behind
const parts = splitByGeneration(pokedex.species, generations);
const folder = new URL("generations/", OUTPUT);
await rm(folder, { recursive: true, force: true });
await mkdir(folder);
for (const [number, own] of parts) {
  await write(`generations/${number}.json`, speciesData(own));
}

await write("species.json", {
  count: pokedex.species.length,
  // The legendary and the mythical ones, which nobody can catch twice
  legendaries: pokedex.species
    .filter(({ legendary }) => legendary)
    .map(({ id }) => id),
  // In the order of the Pokédex
  captureRates: pokedex.species.map(({ captureRate }) => captureRate),
});
