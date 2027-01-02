import { BattleZone, BattleZones } from '../models/battle-zone.model';

const EARLY = ['YOUNGSTER', 'BUG_CATCHER', 'HIKER'];
const MIDDLE = ['YOUNGSTER', 'BUG_CATCHER', 'BLACK_BELT', 'EXPERT'];
const LATE = ['HIKER', 'BLACK_BELT', 'POLICEMAN', 'ROUGHNECK'];
const LAST = ['VETERAN', 'RISING_STAR', 'BURGLAR'];

type Row = [
  id: BattleZone['id'],
  minLevel: number,
  maxLevel: number,
  reputation: number,
  types: BattleZone['types'],
  trainers: string[],
  maxPokemon: number,
  difficulty: BattleZone['difficulty'],
];

const ROWS: Row[] = [
  ['pradera', 2, 8, 1, ['normal', 'grass', 'flying'], EARLY, 3, 'EASY'],
  ['bosque', 9, 17, 8, ['bug', 'grass', 'poison'], EARLY, 3, 'EASY'],
  ['costa', 18, 26, 20, ['water', 'flying', 'electric'], MIDDLE, 4, 'NORMAL'],
  ['cueva', 27, 35, 33, ['rock', 'ground', 'fighting'], MIDDLE, 4, 'NORMAL'],
  ['ruinas', 36, 44, 45, ['ghost', 'psychic', 'dark'], LATE, 5, 'HARD'],
  ['nieve', 45, 54, 58, ['ice', 'steel', 'water'], LATE, 5, 'HARD'],
  ['volcan', 55, 64, 72, ['fire', 'rock', 'ground'], LAST, 6, 'VERY_HARD'],
  ['dragon', 65, 75, 86, ['dragon', 'flying', 'dark'], LAST, 6, 'VERY_HARD'],
];

/** The zones as the server gives them at a level of reputation, with the ones in [news] just open */
export function battleZones(
  reputationLevel: number,
  news: readonly BattleZone['id'][] = [],
): BattleZones {
  return {
    reputationLevel,
    streak: 2,
    streakBonus: 10,
    reputationMultiplier: 15,
    reputationTiers: [
      { from: 0, multiplier: 15 },
      { from: 3, multiplier: 20 },
      { from: 6, multiplier: 25 },
      { from: 10, multiplier: 30 },
      { from: 20, multiplier: 40 },
    ],
    maxReputationMultiplier: 50,
    zones: ROWS.map(
      ([id, minLevel, maxLevel, reputation, types, trainers, maxPokemon, difficulty], index) => ({
        id,
        number: index + 1,
        minLevel,
        maxLevel,
        reputation,
        types,
        legendaries: index >= 4,
        open: reputationLevel >= reputation,
        isNew: news.includes(id),
        difficulty,
        maxPokemon,
        trainers,
      }),
    ),
  };
}
