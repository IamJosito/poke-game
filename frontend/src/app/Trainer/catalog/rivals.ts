import {
  GymLeader,
  LeagueRival,
  NpcRival,
  RivalFace,
  RivalRegion,
  RivalSprite,
} from '../../models/trainer.model';
import { LeagueRival as DrawnRival } from '../../models/gym.model';
import { TRAINER_SPRITES_URL, trainerSpriteUrl } from '../../transformer/trainer.transformer';
import rivalSprites from './rival-sprites.json';
import rivals from './rivals.json';

/**
 * Who can be fought and the sprite each one is drawn with. Kept apart from the catalog of what a
 * trainer can wear, so nothing here reaches the shop or the character picker.
 */
export const RIVAL_SPRITES: readonly RivalSprite[] = rivalSprites.sprites as RivalSprite[];
/** The 40 gym leaders: by region, and by badge in each one */
export const GYM_LEADERS: readonly GymLeader[] = rivals.leaders as unknown as GymLeader[];
/** The four of each region, in the order they are fought in the games */
export const ELITE_FOUR: readonly LeagueRival[] = rivals.eliteFour as unknown as LeagueRival[];
export const CHAMPIONS: readonly LeagueRival[] = rivals.champions as unknown as LeagueRival[];
/** The classes of nameless trainers, with the names of `TrainerCategory` in the API */
export const NPC_RIVALS: readonly NpcRival[] = rivals.npcs as unknown as NpcRival[];

const rivalOnly = new Set(RIVAL_SPRITES.map(({ id }) => id));

/** Where the sprite [id] of a rival is: some are also worn by the players, in their own folder */
export function rivalSpriteUrl(id: string): string {
  return rivalOnly.has(id) ? `${TRAINER_SPRITES_URL}/rivals/${id}.png` : trainerSpriteUrl(id);
}

export function findGymLeader(id: string): GymLeader | undefined {
  return GYM_LEADERS.find((leader) => leader.id === id);
}

/** [region] is needed: Bruno is in the Elite Four of two */
export function findEliteFour(region: RivalRegion, id: string): LeagueRival | undefined {
  return ELITE_FOUR.find((member) => member.region === region && member.id === id);
}

export function findChampion(region: RivalRegion): LeagueRival | undefined {
  return CHAMPIONS.find((champion) => champion.region === region);
}

/** Who the server names as a rival of the league, with the type it says their team is of */
export function leagueFace({ id, region, type, champion }: DrawnRival): RivalFace {
  const where = region as RivalRegion;
  const found = champion ? findChampion(where) : findEliteFour(where, id);
  // One this version does not know yet still has a name and a silhouette
  const {
    name = { es: id, en: id },
    sprite = 'red',
    box = [0, 0, 80, 80] as const,
    woman,
  } = found ?? {};
  return { name, sprite, box, type, ...(woman ? { woman } : {}) };
}

export function findNpc(id: string): NpcRival | undefined {
  return NPC_RIVALS.find((npc) => npc.id === id);
}

/** The class with a man and a woman has a name for each, by the sprite drawn */
const NAMES_BY_SPRITE: Partial<Record<string, NpcRival['name']>> = {
  'expert-gen6': { es: 'Anciano', en: 'Expert' },
  'expertf-gen6': { es: 'Anciana', en: 'Expert' },
};

/** What someone of that class is called, when drawn with that sprite */
export function npcClass(category: string, sprite: string | null): NpcRival['name'] | null {
  return NAMES_BY_SPRITE[sprite ?? ''] ?? findNpc(category)?.name ?? null;
}

/** In the tournament the class goes before a name, so the longest one is shortened as in its design */
const SHORT_CLASSES: Partial<Record<string, NpcRival['name']>> = {
  RISING_STAR: { es: 'Promesa', en: 'Rising Star' },
};

/** A trainer of the tournament, who has a name besides their class */
export function entrantFace(category: string, woman: boolean, name: string): RivalFace {
  const npc = findNpc(category);
  const index = woman && npc?.sprites[1] ? 1 : 0;
  // One this version does not know yet still has a name and a silhouette
  const sprite = npc?.sprites[index] ?? 'red';
  const title = SHORT_CLASSES[category] ?? npcClass(category, sprite);
  return {
    name: title ? { es: `${title.es} ${name}`, en: `${title.en} ${name}` } : { es: name, en: name },
    sprite,
    box: npc?.boxes[index] ?? [0, 0, 80, 80],
    type: null,
    ...(woman ? { woman } : {}),
  };
}

/** The player among them: their sprite can be any, so the box is one where most of them fit */
export function playerFace(sprite: string, name: string): RivalFace {
  return { name: { es: name, en: name }, sprite, box: [12, 4, 56, 76], type: null };
}
