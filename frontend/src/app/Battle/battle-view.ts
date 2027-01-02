import { ReputationBoost } from '../models/reputation.model';
import { movesUpTo, PokedexCatalog } from '../catalog/pokedex-catalog';
import { TranslationKey } from '../i18n/translations';
import { Battle, BattleMember, BattleStat, BattleTeam, StatusId } from '../models/battle.model';
import { StatValues } from '../models/capture.model';
import { PokemonType } from '../models/pokemon-detail.model';
import { Earnings } from '../models/wallet.model';
import { GymWin, LeagueBattle, LeagueEnd } from '../models/gym.model';
import type { TournamentBattle, TournamentEnd } from '../models/tournament.model';
import { Rarity } from '../Minigames/rarity';
import { BattleStatus } from '../shared/BattleAnimations/battle-animations.service';

const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
const ANIMATED_URL = `${SPRITES_URL}/pokemon/versions/generation-v/black-white/animated`;
/** The last species Black and White have animated sprites of */
export const LAST_ANIMATED = 649;

export const BALL_URL = `${SPRITES_URL}/items/poke-ball.png`;

/** What tells how a Pokémon is drawn: `sprite` is that of its form, when it is not its own */
type Look = { pokemonId: number; shiny: boolean; sprite?: string };

/** As it is seen on the battlefield: turned into another one, in disguise or in another form */
export function lookOf(member: BattleMember): Look {
  return member.transformedInto ?? member.disguise ?? member;
}

/** The sprite of a Pokémon as it is seen on the battlefield */
export function spriteOf(member: BattleMember, { back = false, plain = false } = {}): string {
  const { pokemonId, shiny, sprite } = lookOf(member);
  return battleSprite(pokemonId, { back, shiny: shiny && !plain, sprite });
}

export function battleSprite(
  id: number,
  {
    back = false,
    shiny = false,
    sprite,
  }: { back?: boolean; shiny?: boolean; sprite?: string } = {},
): string {
  const folder = `${back ? 'back/' : ''}${shiny ? 'shiny/' : ''}`;
  if (sprite) {
    return `${ANIMATED_URL}/${folder}${sprite}.gif`;
  }
  return id <= LAST_ANIMATED
    ? `${ANIMATED_URL}/${folder}${id}.gif`
    : `${SPRITES_URL}/pokemon/${folder}${id}.png`;
}

/**
 * The moves that may be seen in a battle: those of the player and, as the ones of the rival are not
 * told, all that its Pokémon can know at their level
 */
export function likelyMoves({ player, rival }: Battle, catalog: PokedexCatalog): string[] {
  return [
    ...player.members.flatMap(({ moves }) => moves.map(({ id }) => id)),
    ...rival.members.flatMap(({ pokemonId, level }) => movesUpTo(catalog, pokemonId, level)),
  ];
}

/** The abilities that may be seen in a battle, which are not told: all those of its species */
export function likelyAbilities(battle: Battle, catalog: PokedexCatalog): string[] {
  return speciesOf(battle).flatMap((id) => catalog.speciesAbilities[id] ?? []);
}

/** The species of both teams */
export function speciesOf({ player, rival }: Battle): number[] {
  return [...player.members, ...rival.members].map(({ pokemonId }) => pokemonId);
}

/** Out of 100, and never 0 while there is any left */
export function hpPercent({ hp, maxHp }: BattleMember): number {
  return hp > 0 ? Math.max(1, Math.round((hp / maxHp) * 100)) : 0;
}

/** Green, yellow from half and red from a fifth of the HP: the class of the bar */
export function hpClass(ratio: number): string {
  return ratio > 0.5 ? 'pg-gr' : ratio > 0.2 ? '' : 'pg-rd';
}

/** The fill of the experience bar, from 0 to 100 */
export function expPercent(experience: number, toNext: number): number {
  const total = experience + toNext;
  return total > 0 ? Math.round((experience / total) * 1000) / 10 : 0;
}

export function genderSign(member: Pick<BattleMember, 'gender'>): string {
  return member.gender === 'male' ? '♂' : member.gender === 'female' ? '♀' : '';
}

/** What is asked while who takes the place of the one leaving is chosen */
export function leavingText(team: BattleTeam): TranslationKey {
  if (team.passing) {
    return 'battle.passing';
  }
  if (team.leavingWith === 'teleport') {
    return 'battle.teleported';
  }
  // Without a move of its own, it is an item or one given back that makes it leave
  return team.leavingWith ? 'battle.leaving' : 'battle.ejected';
}

/** The same, under the team */
export function leavingNote(team: BattleTeam): TranslationKey {
  return team.passing
    ? 'battle.passNote'
    : team.leavingWith === 'teleport'
      ? 'battle.teleportNote'
      : 'battle.ejectNote';
}

/** The colours of the tag of each status in the HP box, and the animation that shows it */
export const STATUS_STYLES: Record<StatusId, { bg: string; fg: string; anim: BattleStatus }> = {
  BURN: { bg: '#c8501a', fg: '#ffffff', anim: 'brn' },
  PARALYSIS: { bg: '#f2c94c', fg: '#3b2a00', anim: 'par' },
  SLEEP: { bg: '#6b7280', fg: '#ffffff', anim: 'slp' },
  POISON: { bg: '#8a3fb0', fg: '#ffffff', anim: 'psn' },
  BAD_POISON: { bg: '#8a3fb0', fg: '#ffffff', anim: 'tox' },
  FREEZE: { bg: '#7fd3f0', fg: '#0b2a42', anim: 'frz' },
  CONFUSION: { bg: 'transparent', fg: 'inherit', anim: 'confused' },
};

export const STAT_KEYS = [
  'hp',
  'attack',
  'defense',
  'specialAttack',
  'specialDefense',
  'speed',
] as const satisfies readonly (keyof StatValues)[];

export const STAT_NAMES: Record<BattleStat, string> = {
  ATTACK: 'attack',
  DEFENSE: 'defense',
  SPECIAL_ATTACK: 'specialAttack',
  SPECIAL_DEFENSE: 'specialDefense',
  SPEED: 'speed',
  ACCURACY: 'accuracy',
  EVASION: 'evasion',
};

export type StatRow = { key: keyof StatValues; before: number; after: number };

export function statRows(before: StatValues, after: StatValues): StatRow[] {
  return STAT_KEYS.map((key) => ({ key, before: before[key], after: after[key] }));
}

export type StatsView = {
  kind: 'level' | 'evolution';
  title: string;
  subtitle: string;
  rows: StatRow[];
};

/** A berry eaten in the battle, or an item won in it, with what is told of it */
export type BerryView = {
  item: string;
  key: TranslationKey;
  params: { item: string; name: string; count: number | string };
};

/** The wild Pokémon a battle was with, once it is over */
export type WildView = {
  pokemonId: number;
  name: string;
  image: string;
  shiny: boolean;
  types: PokemonType[];
  level: number;
  /** Only when it was caught; `copy` is which one of its species, or null when it was not kept */
  caught?: {
    rarity: Rarity;
    isNew: boolean;
    copy: number | null;
    full: boolean;
    /** What the capture paid */
    earned: Earnings;
  };
};

/** How a battle against a gym leader ended */
export type GymView = {
  leader: string;
  medal: number;
  /** What it gave; null when it was lost */
  win: GymWin | null;
  /** It was the weekly challenge, which is not fought again once it is won */
  weekly?: boolean;
  /** How many of the Pokémon of the leader fainted, out of `all` */
  beaten: number;
  all: number;
};

/** How a battle of the league was won: a lost one is told in the page of the league */
export type LeagueView = LeagueBattle & { end: LeagueEnd };

/** How a battle of the tournament ended, won or lost */
export type TournamentView = TournamentBattle & { end: TournamentEnd };

export type ResultView = {
  outcome: 'WON' | 'LOST' | 'CAUGHT';
  trainer: boolean;
  experience: number;
  reputation: number;
  /** What multiplied it, if it gave any */
  boost?: ReputationBoost;
  money: number;
  streak: number;
  /** Wins in a row of the Arcade series; only there */
  runWins?: number;
  /** The wins counted for the next rare item to choose; only in the story at very hard */
  rare?: { wins: number; of: number };
  /** Only against a wild one that could be caught, unless it won */
  wild?: WildView;
  /** Only against a gym leader */
  gym?: GymView;
  /** Only in the league */
  league?: LeagueView;
  /** Only in the tournament */
  tournament?: TournamentView;
  /** The Protected streak has kept the streak of a loss */
  streakProtected?: boolean;
  /** Those eaten in it and, after them, the items taken from a wild one, if there are any */
  berries?: BerryView[];
};

/** A Pokémon of the team in the panel of experience */
export type TeamExperienceRow = {
  index: number;
  name: string;
  image: string;
  level: number;
  /** The fill of its bar, from 0 to 100 */
  percent: number;
  /** What it gets; null when nothing */
  gain: number | null;
  /** Why it gets nothing, when that shows */
  state: 'ready' | 'fainted' | 'max';
};

export type EvolutionView = {
  from: string;
  to: string;
  /** The new species is revealed */
  done: boolean;
  fromName: string;
  toName: string;
};
