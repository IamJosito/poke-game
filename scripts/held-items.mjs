// Writes the catalog of the items a Pokémon can hold in battle: PokeAPI id, name and description in
// Spanish and English, family, rarity, price and icon. The backend and the frontend get the same
// file. The backend also gets which items the wild Pokémon hold, and how often. Run it with `node scripts/held-items.mjs`; the app never asks PokeAPI for this.
//
// The families below are ours. To be sure none is missing, the script stops when Pokémon Showdown
// has an item with an effect in battle that is neither in a family nor left out on purpose.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const RAW = "https://raw.githubusercontent.com";
const CSV = `${RAW}/PokeAPI/pokeapi/master/data/v2/csv`;
const SPRITES = `${RAW}/PokeAPI/sprites/master/sprites/items`;
const SHOWDOWN = `${RAW}/smogon/pokemon-showdown/master/data/items.ts`;
const LANGUAGES = { es: "7", en: "9" };
const PARALLEL = 8;

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const OUTPUTS = [
  path("../backend/src/main/resources/items/held-items.json"),
  path("../frontend/src/app/catalog/held-items.json"),
];
const WILD_OUTPUT = path("../backend/src/main/resources/items/wild-held-items.json");
/** The Pokémon of the game, from the first one of the National Pokédex */
const { species: SPECIES } = JSON.parse(
  await readFile(path("./species-limit.json"), "utf8"),
);
/** The 22 berries of the capture keep the price they have in the shop */
const CAPTURE_BERRIES = path("../frontend/src/app/shared/Wallet/berries.json");

const TYPES =
  "normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy".split(
    " ",
  );

/** The items of each family, in the order the catalog lists them */
const FAMILIES = {
  "type-booster":
    "silk-scarf charcoal mystic-water magnet miracle-seed never-melt-ice black-belt poison-barb soft-sand sharp-beak twisted-spoon silver-powder hard-stone spell-tag dragon-fang black-glasses metal-coat fairy-feather",
  incense:
    "sea-incense wave-incense rose-incense odd-incense rock-incense lax-incense full-incense",
  plate:
    "flame-plate splash-plate zap-plate meadow-plate icicle-plate fist-plate toxic-plate earth-plate sky-plate mind-plate insect-plate stone-plate spooky-plate draco-plate dread-plate iron-plate pixie-plate",
  gem: TYPES.map((type) => `${type}-gem`).join(" "),
  offense:
    "choice-band choice-specs choice-scarf life-orb expert-belt muscle-band wise-glasses metronome punching-glove loaded-dice scope-lens razor-claw wide-lens zoom-lens kings-rock razor-fang power-herb quick-claw",
  defense:
    "focus-sash focus-band assault-vest eviolite rocky-helmet heavy-duty-boots bright-powder air-balloon safety-goggles covert-cloak clear-amulet ability-shield protective-pads utility-umbrella",
  recovery:
    "leftovers black-sludge shell-bell big-root berry-juice white-herb mental-herb",
  "stat-raiser":
    "weakness-policy absorb-bulb cell-battery luminous-moss snowball adrenaline-orb throat-spray blunder-policy mirror-herb",
  field:
    "damp-rock heat-rock smooth-rock icy-rock light-clay terrain-extender electric-seed grassy-seed misty-seed psychic-seed room-service",
  tactical:
    "eject-button eject-pack red-card shed-shell binding-band grip-claw destiny-knot float-stone",
  drawback:
    "flame-orb toxic-orb iron-ball lagging-tail sticky-barb ring-target macho-brace power-weight power-bracer power-belt power-lens power-band power-anklet",
  species: [
    "light-ball thick-club stick lucky-punch metal-powder quick-powder deep-sea-tooth deep-sea-scale soul-dew",
    "adamant-orb lustrous-orb griseous-orb adamant-crystal lustrous-globe griseous-core",
    "douse-drive shock-drive burn-drive chill-drive",
    ...TYPES.filter((type) => type !== "normal").map((type) => `${type}-memory`),
    "rusted-sword rusted-shield booster-energy wellspring-mask hearthflame-mask cornerstone-mask",
  ].join(" "),
  reward: "lucky-egg amulet-coin everstone",
  "status-berry":
    "cheri-berry chesto-berry pecha-berry rawst-berry aspear-berry persim-berry lum-berry",
  "healing-berry":
    "oran-berry sitrus-berry leppa-berry figy-berry wiki-berry mago-berry aguav-berry iapapa-berry",
  "type-berry":
    "chilan-berry occa-berry passho-berry wacan-berry rindo-berry yache-berry chople-berry kebia-berry shuca-berry coba-berry payapa-berry tanga-berry charti-berry kasib-berry haban-berry colbur-berry babiri-berry roseli-berry",
  "pinch-berry":
    "liechi-berry ganlon-berry salac-berry petaya-berry apicot-berry lansat-berry starf-berry micle-berry custap-berry",
  "reaction-berry":
    "enigma-berry jaboca-berry rowap-berry kee-berry maranga-berry",
};

/** The ones that decide battles: they are won, never sold */
const RARE = new Set(
  "leftovers focus-sash life-orb choice-band choice-specs choice-scarf assault-vest eviolite rocky-helmet heavy-duty-boots weakness-policy black-sludge expert-belt".split(
    " ",
  ),
);

const FAMILY_PRICES = {
  gem: 3000,
  "type-booster": 4000,
  incense: 4000,
  plate: 4000,
};
const ITEM_PRICE = 10000;
const BERRY_PRICES = {
  "oran-berry": 600,
  "aspear-berry": 800,
  "persim-berry": 800,
  "leppa-berry": 1000,
  "sitrus-berry": 1500,
  "figy-berry": 1500,
  "wiki-berry": 1500,
  "mago-berry": 1500,
  "aguav-berry": 1500,
  "iapapa-berry": 1500,
  "lum-berry": 2500,
};
const BERRY_PRICE = 2000;

const COMMON_FAMILIES = new Set([
  "type-booster",
  "incense",
  "plate",
  "gem",
  "status-berry",
  "type-berry",
]);
const COMMON = new Set(["oran-berry", "leppa-berry"]);
const UNCOMMON = new Set(["lum-berry"]);

/** What Showdown gives an effect in battle and is left out on purpose */
const LEFT_OUT = [
  /^(redorb|blueorb)$/, // Groudon and Kyogre: they come with primal reversion
  /^leek$/, // PokeAPI only has it as `stick`, its old name
  /^(mail|vilevial)$/, // Mail does nothing in battle, and the vial is of a made up Pokémon
  // Only of the second generation
  /^(berry|goldberry|bitterberry|burntberry|iceberry|mintberry|miracleberry|mysteryberry|przcureberry|psncureberry|pinkbow|polkadotbow|berserkgene)$/,
  // Berries of the e-Reader cards, which PokeAPI does not have
  /^(drash|eggant|ginema|pumkin|touga|yago)berry$/,
  // Contest and friendship berries, whose `onEat` does nothing
  /^(belue|bluk|cornn|durin|magost|nanab|nomel|pamtre|pinap|rabuta|razz|spelon|watmel|wepear)berry$/,
  /^(grepa|hondew|kelpsy|pomeg|qualot|tamato)berry$/,
];

/** The names PokeAPI only has from older games, cut short or since changed */
const SPANISH_NAMES = {
  "focus-sash": "Banda Focus",
  "focus-band": "Cinta Focus",
  eviolite: "Mineral Evolutivo",
  "metal-coat": "Revestimiento Metálico",
};
// The items the whole team shares are not held here, unlike in the games
const OWN_DESCRIPTIONS = {
  "lucky-egg": {
    es: "Huevo lleno de felicidad. Todo el equipo gana un 50 % más de experiencia. No se equipa: se activa en la Mochila.",
    en: "An egg filled with happiness. The whole team earns 50% more experience. It is not held: turn it on in the Bag.",
  },
  "amulet-coin": {
    es: "Dobla el dinero que se gana en combate, también con amigos. Vale para todo el equipo. No se equipa: se activa en la Mochila.",
    en: "It doubles the money won in battle, with friends too. It counts for the whole team. It is not held: turn it on in the Bag.",
  },
};
const MISSING_TEXT = /can.?t be used|no se puede (usar|utilizar)|no puede usarse/i;

async function download(url, attempt = 1) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`${response.status} ${url}`);
    }
    return await response.text();
  } catch (error) {
    if (attempt >= 4) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    return download(url, attempt + 1);
  }
}

/** The rows of a CSV as objects, with line breaks and doubled quotes inside the quoted fields */
function parseCsv(text) {
  const rows = [[]];
  const pattern = /("(?:[^"]|"")*"|[^,\n]*)(,|\n|$)/gy;
  let match;
  while (pattern.lastIndex < text.length && (match = pattern.exec(text))) {
    const [, field, end] = match;
    rows
      .at(-1)
      .push(
        field.startsWith('"') ? field.slice(1, -1).replaceAll('""', '"') : field,
      );
    if (end === "\n") {
      rows.push([]);
    }
  }
  const [header, ...body] = rows.filter((row) => row.length > 1);
  return body.map((row) =>
    Object.fromEntries(header.map((name, index) => [name, row[index]])),
  );
}

const csv = async (name) => parseCsv(await download(`${CSV}/${name}.csv`));

/** The items with an effect in battle of Showdown, without mega stones, Z-crystals nor Poké Balls */
function battleItems(source) {
  const items = [];
  for (const [, id, body] of source.matchAll(/\n\t(\w+): \{\n([\s\S]*?)\n\t\},/g)) {
    if (/^\t\t(megaStone|zMove|isPokeball)\b/m.test(body)) {
      continue;
    }
    if (/^\t\ton[A-Z]\w*[(:]/m.test(body)) {
      items.push(id);
    }
  }
  return items;
}

const families = Object.entries(FAMILIES).flatMap(([family, ids]) =>
  ids.split(" ").map((id) => ({ id, family })),
);
const [items, wild, versions, versionGroups, names, texts, showdown, berries] = await Promise.all([
  csv("items"),
  csv("pokemon_items"),
  csv("versions"),
  csv("version_groups"),
  csv("item_names"),
  csv("item_flavor_text"),
  download(SHOWDOWN),
  readFile(CAPTURE_BERRIES, "utf8").then(JSON.parse),
]);

const known = new Set(families.map(({ id }) => id.replaceAll("-", "")));
if (known.size !== families.length) {
  throw new Error("An item is in two families");
}
const forgotten = battleItems(showdown).filter(
  (id) => !known.has(id) && !LEFT_OUT.some((pattern) => pattern.test(id)),
);
if (forgotten.length > 0) {
  throw new Error(`With an effect in battle and in no family: ${forgotten}`);
}

const capturePrices = new Map(berries.berries.map(({ id, price }) => [id, price]));

function priceOf(id, family) {
  if (RARE.has(id)) {
    return null;
  }
  if (id.endsWith("-berry")) {
    return capturePrices.get(id) ?? BERRY_PRICES[id] ?? BERRY_PRICE;
  }
  return FAMILY_PRICES[family] ?? ITEM_PRICE;
}

function rarityOf(id, family) {
  if (RARE.has(id)) {
    return "rare";
  }
  const common = COMMON_FAMILIES.has(family) || COMMON.has(id);
  return common && !UNCOMMON.has(id) ? "common" : "uncommon";
}

const catalog = families.map(({ id, family }) => {
  // PokeAPI has the Roseli Berry twice, and the first one is the one the capture uses
  const item = items.find(({ identifier }) => identifier === id);
  if (!item) {
    throw new Error(`PokeAPI has no ${id}`);
  }
  const inLanguage = (language) => {
    const name = names.find(
      (row) => row.item_id === item.id && row.local_language_id === language,
    )?.name;
    // The newest games go last
    const description = texts
      .filter((row) => row.item_id === item.id && row.language_id === language)
      .sort((a, b) => a.version_group_id - b.version_group_id)
      .map((row) => row.flavor_text.replace(/\u00ad\s*/g, "").replace(/\s+/g, " ").trim())
      .filter((text) => text && !MISSING_TEXT.test(text))
      .at(-1);
    if (!name || !description) {
      throw new Error(`No name or description for ${id} in ${language}`);
    }
    return { name, description };
  };
  const es = inLanguage(LANGUAGES.es);
  const en = inLanguage(LANGUAGES.en);
  return {
    id,
    name: { es: SPANISH_NAMES[id] ?? es.name, en: en.name },
    description: OWN_DESCRIPTIONS[id] ?? { es: es.description, en: en.description },
    family,
    rarity: rarityOf(id, family),
    price: priceOf(id, family),
    icon: `${id}.png`,
  };
});

// The icon stays empty when PokeAPI has none
const pending = [...catalog];
const checkIcons = async () => {
  for (let item = pending.shift(); item; item = pending.shift()) {
    const response = await fetch(`${SPRITES}/${item.icon}`, { method: "HEAD" });
    if (response.status === 404) {
      item.icon = null;
    } else if (!response.ok) {
      throw new Error(`${response.status} ${item.icon}`);
    }
  }
};
await Promise.all(Array.from({ length: PARALLEL }, checkIcons));

const json = `[\n${catalog.map((item) => `  ${JSON.stringify(item)}`).join(",\n")}\n]\n`;
await Promise.all(OUTPUTS.map((output) => writeFile(output, json)));

// What each species holds in the newest game that says anything of it, out of 100. Only the items of
// the catalog count, also when that leaves the species without any.
const groupOrder = new Map(versionGroups.map(({ id, order }) => [id, Number(order)]));
const gameOrder = new Map(
  versions.map(({ id, version_group_id }) => [id, groupOrder.get(version_group_id)]),
);
const itemNames = new Map(items.map(({ id, identifier }) => [id, identifier]));
const wildItems = Array.from({ length: SPECIES }, (_, index) => {
  const pokemonId = index + 1;
  const rows = wild.filter((row) => Number(row.pokemon_id) === pokemonId);
  const newest = Math.max(...rows.map((row) => gameOrder.get(row.version_id)));
  const chances = new Map();
  for (const row of rows) {
    const id = itemNames.get(row.item_id);
    if (gameOrder.get(row.version_id) !== newest || !families.some((item) => item.id === id)) {
      continue;
    }
    const chance = Number(row.rarity);
    if ((chances.get(id) ?? chance) !== chance) {
      throw new Error(`Two chances of ${id} for ${pokemonId} in the same game`);
    }
    chances.set(id, chance);
  }
  return { pokemonId, items: [...chances].map(([id, chance]) => ({ id, chance })) };
}).filter((species) => species.items.length > 0);
const wildJson = `[\n${wildItems.map((species) => `  ${JSON.stringify(species)}`).join(",\n")}\n]\n`;
await writeFile(WILD_OUTPUT, wildJson);

const count = (field) =>
  Object.entries(Object.groupBy(catalog, (item) => item[field]))
    .map(([key, group]) => `${key} ${group.length}`)
    .join(", ");
console.log(`Wrote ${catalog.length} items: ${count("family")}`);
console.log(`By rarity: ${count("rarity")}`);
console.log(`Held in the wild: by ${wildItems.length} species`);
console.log(
  `Without icon: ${catalog.filter(({ icon }) => !icon).map(({ id }) => id)}`,
);
