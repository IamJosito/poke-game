import { TranslationKey } from '../i18n/translations';
import { Battle } from '../models/battle.model';
import { PokemonType } from '../models/pokemon-detail.model';
import type { LanguageService } from '../services/language.service';
import { findGymLeader, findNpc, rivalSpriteUrl } from '../Trainer/catalog/rivals';

/** Where a battle is when nothing says otherwise: a class of `GameFrame/_scene.scss` */
export const BATTLE_SCENE = 'pg-com';
/** Where the leaders fight */
export const GYM_SCENE = 'pg-gimnasio';

/**
 * Who comes out alone before a battle and what is told of them. It is all data, so whoever is
 * fought is introduced in the same way: a nameless trainer, a leader or a rival of a tournament
 */
export type TrainerPresentation = {
  name: string;
  /** Address of a sprite of 80 × 80 */
  sprite: string;
  /** The empty rows of the sprite under their feet, which would leave them in the air */
  under?: number;
  /** Under the name: how hard they are, or who they are */
  detail: string;
  /** How many Pokémon they bring */
  pokemon: number;
  /** The levels of their Pokémon; its place is not shown without it */
  levels?: { min: number; max: number };
  /** The type of the Pokémon of a leader */
  type?: PokemonType;
  /** What is told in the box of the message while they wait */
  phrase: string;
  /** What the button that starts the battle says; «Continue» if nothing is said */
  action?: TranslationKey;
  /** Background of the battle: a class of `GameFrame/_scene.scss` */
  scene: string;
};

/** The sprites of the trainers are squares of this many pixels */
const SPRITE_SIDE = 80;

/** The class with a man and a woman has a name for each, by the sprite drawn */
const NAMES: Partial<Record<string, { es: string; en: string }>> = {
  'expert-gen6': { es: 'Anciano', en: 'Expert' },
  'expertf-gen6': { es: 'Anciana', en: 'Expert' },
};
/** Those the texts speak of as women */
const WOMEN: ReadonlySet<string> = new Set(['expertf-gen6']);
/** The leaders that are two people */
const PAIRS: ReadonlySet<string> = new Set(['tate-liza']);

/** The sprite of the trainer that is fought, always the same one in a battle; null without any */
function spriteOf({ id, trainer, leader }: Battle): string | null {
  if (leader) {
    return findGymLeader(leader)?.sprite ?? null;
  }
  const sprites = trainer ? findNpc(trainer)?.sprites : null;
  return sprites?.length ? sprites[pick(id, sprites.length)] : null;
}

/** What is said of a trainer, with the article they take */
export type TrainerText = 'versus' | 'challenge' | 'sentOut' | 'withdraws' | 'beaten';
/** Only the leaders are told of when they win */
export type LeaderText = TrainerText | 'lostTo';

/** The same of a gym leader, who is called by their name */
export function leaderText<T extends LeaderText>(leader: string, key: T) {
  return PAIRS.has(leader) ? (`battleLeaders.${key}` as const) : (`battleLeader.${key}` as const);
}

export function trainerText<T extends TrainerText>(battle: Battle | null, key: T) {
  if (battle?.leader) {
    return leaderText(battle.leader, key);
  }
  const sprite = battle && spriteOf(battle);
  return sprite && WOMEN.has(sprite) ? (`battleWoman.${key}` as const) : (`battle.${key}` as const);
}

/** The name of a gym leader, as it is written: only the titles have it in capitals */
export function leaderName(leader: string, language: LanguageService): string {
  return findGymLeader(leader)?.name[language.language()] ?? leader;
}

/** The name of the class of trainer that is fought, or null when it is not one with a sprite */
export function npcName(battle: Battle, language: LanguageService): string | null {
  if (battle.leader) {
    return leaderName(battle.leader, language).toLocaleUpperCase();
  }
  const name =
    NAMES[spriteOf(battle) ?? ''] ?? (battle.trainer && findNpc(battle.trainer)?.name) ?? null;
  return name && name[language.language()].toLocaleUpperCase();
}

/** How the trainer of a battle is introduced, or null when nobody is */
export function presentationOf(
  battle: Battle,
  language: LanguageService,
): TrainerPresentation | null {
  const sprite = spriteOf(battle);
  const name = npcName(battle, language);
  if (!sprite || !name) {
    return null;
  }
  const { difficulty, zone, zoneLevels, leader, medal } = battle;
  const face = leader && findGymLeader(leader);
  if (face) {
    const [, top, , height] = face.box;
    const levels = battle.rival.members.map(({ level }) => level);
    return {
      name,
      sprite: rivalSpriteUrl(sprite),
      under: SPRITE_SIDE - top - height,
      detail: language.translate('gyms.leaderOf', { number: medal ?? '' }),
      pokemon: levels.length,
      levels: { min: Math.min(...levels), max: Math.max(...levels) },
      type: face.type,
      phrase: language.translate(trainerText(battle, 'challenge'), {
        trainer: leaderName(leader, language),
      }),
      action: 'battle.toBattle',
      scene: GYM_SCENE,
    };
  }
  return {
    name,
    sprite: rivalSpriteUrl(sprite),
    detail: difficulty ? language.translate(`battleDifficulty.${difficulty}`) : '',
    pokemon: battle.rival.members.length,
    ...(zoneLevels ? { levels: zoneLevels } : {}),
    phrase: language.translate(trainerText(battle, 'challenge'), { trainer: name }),
    scene: zone ? `pg-${zone}` : BATTLE_SCENE,
  };
}

/** Always the same one of `count` for the same battle */
function pick(id: number | string, count: number): number {
  const sum = [...String(id)].reduce((total, letter) => total * 31 + letter.charCodeAt(0), 0);
  return sum % count;
}
