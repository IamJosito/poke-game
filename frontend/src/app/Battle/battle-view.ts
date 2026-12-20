import { BattleMember, BattleStat, StatusId } from '../models/battle.model';
import { StatValues } from '../models/capture.model';
import { PokemonType } from '../models/pokemon-detail.model';
import { BattleStatus } from '../shared/BattleAnimations/battle-animations.service';
import { typeColor } from '../shared/TypeLabel/type-style';

const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
const ANIMATED_URL = `${SPRITES_URL}/pokemon/versions/generation-v/black-white/animated`;
/** The last species Black and White have animated sprites of */
export const LAST_ANIMATED = 649;

export const BALL_URL = `${SPRITES_URL}/items/poke-ball.png`;

export function battleSprite(id: number, { back = false, shiny = false } = {}): string {
  const folder = `${back ? 'back/' : ''}${shiny ? 'shiny/' : ''}`;
  return id <= LAST_ANIMATED
    ? `${ANIMATED_URL}/${folder}${id}.gif`
    : `${SPRITES_URL}/pokemon/${folder}${id}.png`;
}

/** Green, yellow from half and red from a fifth of the HP */
export function hpColor(ratio: number): string {
  return ratio > 0.5 ? '#3cc46a' : ratio > 0.2 ? '#efb51c' : '#e8483a';
}

/** The fill of the experience bar, from 0 to 100 */
export function expPercent(experience: number, toNext: number): number {
  const total = experience + toNext;
  return total > 0 ? Math.round((experience / total) * 1000) / 10 : 0;
}

export function genderSign(member: BattleMember): string {
  return member.gender === 'male' ? '♂' : member.gender === 'female' ? '♀' : '';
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

/** The types of the designs keep their colours; the rest are made from the colour of the type */
const MOVE_COLORS: Partial<Record<PokemonType, { bg: string; icon: string }>> = {
  normal: { bg: '#ebe6cf', icon: '#8f8d6c' },
  fire: { bg: '#fbd3ad', icon: '#d2601a' },
  psychic: { bg: '#f9cfe0', icon: '#d6457c' },
};

export function moveColors(type: PokemonType): { bg: string; icon: string } {
  return (
    MOVE_COLORS[type] ?? {
      bg: `color-mix(in srgb, ${typeColor(type)} 35%, #fff)`,
      icon: typeColor(type),
    }
  );
}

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

export type StatsView = { kind: 'level' | 'evolution'; title: string; rows: StatRow[] };

export type ResultView = {
  outcome: 'WON' | 'LOST';
  trainer: boolean;
  experience: number;
  reputation: number;
  money: number;
  streak: number;
  /** Wins in a row of the Arcade series; only there */
  runWins?: number;
};

export type EvolutionView = {
  from: string;
  to: string;
  /** The new species is revealed */
  done: boolean;
  fromName: string;
  toName: string;
};
