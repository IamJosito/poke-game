import { TranslationKey } from '../i18n/translations';
import { Battle, TrainerCategory } from '../models/battle.model';
import { PokemonType } from '../models/pokemon-detail.model';
import type { LanguageService } from '../services/language.service';
import { findNpc, rivalSpriteUrl } from '../Trainer/catalog/rivals';

/** Where a battle is when nothing says otherwise: a class of `GameFrame/_scene.scss` */
export const BATTLE_SCENE = 'pg-com';

/**
 * Who comes out alone before a battle and what is told of them. It is all data, so whoever is
 * fought is introduced in the same way: a nameless trainer, a leader or a rival of a tournament
 */
export type TrainerPresentation = {
  name: string;
  /** Address of a sprite of 80 × 80 */
  sprite: string;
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

/** The story has one class of trainer for each difficulty, which the server does not tell */
const DIFFICULTIES: Partial<Record<TrainerCategory, TranslationKey>> = {
  YOUNGSTER: 'battleDifficulty.EASY',
  BUG_CATCHER: 'battleDifficulty.NORMAL',
  HIKER: 'battleDifficulty.HARD',
  VETERAN: 'battleDifficulty.VERY_HARD',
};

/** The name of the class of trainer that is fought, or null when it is not one with a sprite */
export function npcName({ trainer }: Battle, language: LanguageService): string | null {
  const npc = trainer && findNpc(trainer);
  return npc ? npc.name[language.language()].toLocaleUpperCase() : null;
}

/** How the trainer of a battle is introduced, or null when nobody is */
export function presentationOf(
  battle: Battle,
  language: LanguageService,
): TrainerPresentation | null {
  const sprites = battle.trainer ? findNpc(battle.trainer)?.sprites : null;
  const name = npcName(battle, language);
  if (!sprites?.length || !name) {
    return null;
  }
  const difficulty = DIFFICULTIES[battle.trainer!];
  return {
    name,
    sprite: rivalSpriteUrl(sprites[pick(battle.id, sprites.length)]),
    detail: difficulty ? language.translate(difficulty) : '',
    pokemon: battle.rival.members.length,
    phrase: language.translate('battle.challenge', { trainer: name }),
    scene: BATTLE_SCENE,
  };
}

/** Always the same one of `count` for the same battle */
function pick(id: number | string, count: number): number {
  const sum = [...String(id)].reduce((total, letter) => total * 31 + letter.charCodeAt(0), 0);
  return sum % count;
}
