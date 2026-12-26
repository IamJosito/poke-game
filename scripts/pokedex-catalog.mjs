// Writes the names the Data modal of the Box shows, in Spanish and English, from the Pokédex of the
// backend: the types and base stats of each species, the natures with the stat they raise and lower,
// the abilities and the moves with their type, class, power, accuracy, PP and description, plus what
// each species learns, by level and in any other way, and the abilities it can have. The moves nobody
// can have yet are left out. Also what the rest of the app needs without loading all that, in
// species.json: how many species there are, the legendary ones and the capture rates. Run it with `node scripts/pokedex-catalog.mjs` after
// `scripts/pokedex-data.mjs`, and whenever `disabled-moves.json` changes; then format the result with
// `npx prettier --write src/app/catalog/{pokedex-catalog,species}.json` in `frontend/`.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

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
const OUTPUT = fileURLToPath(
  new URL("../frontend/src/app/catalog/pokedex-catalog.json", import.meta.url),
);
const SPECIES_OUTPUT = fileURLToPath(
  new URL("../frontend/src/app/catalog/species.json", import.meta.url),
);

const pokedex = JSON.parse(await readFile(INPUT, "utf8"));

const disabled = new Set(JSON.parse(await readFile(DISABLED, "utf8")));
const enabled = (id) => !disabled.has(id);
const learnable = JSON.parse(await readFile(LEARNABLE, "utf8"));
// A Pokémon may have been given one of these before it was disabled, so its name is still needed
const byLevel = new Set(
  pokedex.species.flatMap(({ moves }) => moves.map(({ id }) => id)),
);

const catalog = {
  species: Object.fromEntries(
    pokedex.species.map(({ id, types }) => [id, types]),
  ),
  // HP, attack, defense, special attack, special defense and speed
  baseStats: Object.fromEntries(
    pokedex.species.map(({ id, baseStats }) => [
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
    pokedex.moves.filter(({ id }) => enabled(id) || byLevel.has(id)).map(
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
  // The abilities each species can have, the hidden one last
  speciesAbilities: Object.fromEntries(
    pokedex.species.map(({ id, abilities }) => [
      id,
      [...abilities].sort((a, b) => a.hidden - b.hidden).map(({ id }) => id),
    ]),
  ),
  // What each species learns by level in its newest game: [move, level] pairs, in the order of the
  // Pokédex. The Pokémon just generated have the last ones
  learnsets: Object.fromEntries(
    pokedex.species.map(({ id, moves }) => [
      id,
      moves
        .filter((move) => enabled(move.id))
        .map((move) => [move.id, move.level]),
    ]),
  ),
  // What each species can be taught: the level each move asks for, and those that ask for none
  learnable: Object.fromEntries(
    learnable.map(({ id, level, machine, tutor, egg }) => [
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
};

await writeFile(OUTPUT, `${JSON.stringify(catalog)}\n`);
console.log(`Wrote ${OUTPUT}`);

const species = {
  count: pokedex.species.length,
  // The legendary and the mythical ones, which nobody can catch twice
  legendaries: pokedex.species
    .filter(({ legendary }) => legendary)
    .map(({ id }) => id),
  // In the order of the Pokédex
  captureRates: pokedex.species.map(({ captureRate }) => captureRate),
};
await writeFile(SPECIES_OUTPUT, `${JSON.stringify(species)}\n`);
console.log(`Wrote ${SPECIES_OUTPUT}`);
