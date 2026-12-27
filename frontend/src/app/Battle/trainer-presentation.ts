import { TranslationKey } from '../i18n/translations';
import { Battle } from '../models/battle.model';
import { LeagueBattle } from '../models/gym.model';
import { PokemonType } from '../models/pokemon-detail.model';
import type { LanguageService } from '../services/language.service';
import type { TournamentBattle } from '../models/tournament.model';
import {
  entrantFace,
  findGymLeader,
  findNpc,
  leagueFace,
  npcClass,
  rivalSpriteUrl,
} from '../Trainer/catalog/rivals';
import { roundKey } from '../Tournament/rounds';

/** Where a battle is when nothing says otherwise: a class of `GameFrame/_scene.scss` */
export const BATTLE_SCENE = 'pg-com';
/** Where the leaders fight */
export const GYM_SCENE = 'pg-gimnasio';
/** Where the Elite Four and the Champion do */
export const LEAGUE_SCENE = 'pg-liga';
/** Where the tournament is */
export const TOURNAMENT_SCENE = 'pg-torneo';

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

/** Those the texts speak of as women */
const WOMEN: ReadonlySet<string> = new Set(['expertf-gen6']);
/** The leaders that are two people */
const PAIRS: ReadonlySet<string> = new Set(['tate-liza']);

/** Who a battle of the league is against */
export function faceOf({ rival, ...battle }: LeagueBattle) {
  return leagueFace({ id: rival, ...battle });
}

/** What someone of the league is: of the Elite Four or a Champion, who may be a woman */
export function leagueTitle(champion: boolean, woman = false) {
  return champion ? (woman ? 'league.championF' : 'league.champion') : 'league.elite';
}

/** Who a battle of the tournament is against */
export function rivalOf({ rival }: TournamentBattle) {
  return entrantFace(rival.category, rival.woman, rival.name);
}

/** The sprite of the trainer that is fought, always the same one in a battle; null without any */
function spriteOf({ id, trainer, leader, league, tournament }: Battle): string | null {
  if (tournament) {
    return rivalOf(tournament).sprite;
  }
  if (league) {
    return faceOf(league).sprite;
  }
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
  if (battle?.league) {
    return !battle.league.champion
      ? (`battleElite.${key}` as const)
      : faceOf(battle.league).woman
        ? (`battleChampionF.${key}` as const)
        : (`battleChampion.${key}` as const);
  }
  if (battle?.tournament) {
    // They have a name, so they take no article either
    return `battleEntrant.${key}` as const;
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
  if (battle.league) {
    return faceOf(battle.league).name[language.language()].toLocaleUpperCase();
  }
  if (battle.tournament) {
    return rivalOf(battle.tournament).name[language.language()].toLocaleUpperCase();
  }
  const name = battle.trainer ? npcClass(battle.trainer, spriteOf(battle)) : null;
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
  const { difficulty, gymDifficulty, zone, zoneLevels, leader, medal, league, tournament } = battle;
  const face = tournament
    ? rivalOf(tournament)
    : league
      ? faceOf(league)
      : leader && findGymLeader(leader);
  if (face) {
    const [, top, , height] = face.box;
    const hard = gymDifficulty === 'hard' ? ` · ${language.translate('gyms.hard')}` : '';
    const levels = battle.rival.members.map(({ level }) => level);
    return {
      name,
      sprite: rivalSpriteUrl(sprite),
      under: SPRITE_SIDE - top - height,
      detail: tournament
        ? language.translate(roundKey('final', tournament.round))
        : league
          ? language.translate(leagueTitle(league.champion, face.woman)) + hard
          : language.translate('gyms.leaderOf', { number: medal ?? '' }) + hard,
      pokemon: levels.length,
      levels: { min: Math.min(...levels), max: Math.max(...levels) },
      // Without it, their team is of several
      ...(face.type ? { type: face.type } : {}),
      phrase: language.translate(trainerText(battle, 'challenge'), {
        trainer: leader ? leaderName(leader, language) : name,
      }),
      ...(tournament ? {} : { action: 'battle.toBattle' as const }),
      scene: tournament ? TOURNAMENT_SCENE : league ? LEAGUE_SCENE : GYM_SCENE,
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
