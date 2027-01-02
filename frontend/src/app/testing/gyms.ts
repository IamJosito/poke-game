import {
  GymLeader,
  GymLeague,
  GymReward,
  Gyms,
  GymWin,
  LeagueEnd,
  LeagueRival,
  LeagueRun,
  WeeklyChallenge,
} from '../models/gym.model';
import { GYM_LEADERS } from '../Trainer/catalog/rivals';
import { copyOf } from './captures';
import { convertToParamMap, Data, Params } from '@angular/router';
import { of } from 'rxjs';

/** The lowest level of the leaders of each medal */
const LEVELS = [11, 17, 22, 28, 33, 38, 42, 46];

export function rewardOf(changes: Partial<GymReward> = {}): GymReward {
  return { money: 1000, reputation: 40, item: { id: 'rock-gem', money: null }, ...changes };
}

/** This week's challenge, against Misty */
export function weeklyOf(changes: Partial<WeeklyChallenge> = {}): WeeklyChallenge {
  return {
    leader: 'misty',
    type: 'water',
    region: 'Kanto',
    minLevel: 18,
    maxLevel: 21,
    teamSize: 6,
    won: false,
    reward: rewardOf({ money: 22, reputation: 0, item: null }),
    ...changes,
  };
}

/** A league with those leaders beaten, whose teams start at `levels`, by medal, and ask for `required` */
function leagueOf(beaten: string[], levels: number[], required?: number): GymLeague {
  const medals = [
    ...new Set(GYM_LEADERS.filter(({ id }) => beaten.includes(id)).map(({ medal }) => medal)),
  ].sort((a, b) => a - b);
  return {
    medals,
    league: {
      open: medals.length === levels.length,
      requiredLevel: required ?? 50,
      beaten: 0,
      run: null,
      firstReward: { ...rewardOf(), battles: [1500, 2000, 2500, 3000] },
      repeatReward: { ...rewardOf({ item: null }), battles: [40, 60, 80, 100] },
    },
    tiers: levels.map((level, index) => {
      const medal = index + 1;
      return {
        medal,
        open: medal === 1 || medals.includes(medal - 1),
        won: medals.includes(medal),
        leaders: GYM_LEADERS.filter((leader) => leader.medal === medal).map(
          ({ id, type, region }): GymLeader => ({
            id,
            type,
            region,
            minLevel: level,
            maxLevel: required === undefined ? level + 4 : level,
            requiredLevel: required ?? level,
            teamSize: 6,
            beaten: beaten.includes(id),
            firstReward: rewardOf(),
            repeatReward: rewardOf({ money: 22, reputation: 0, item: null }),
          }),
        ),
      };
    }),
  };
}

/** What `GET /api/gyms` says to who has beaten those leaders in normal and none in hard */
export function gymsOf(...beaten: string[]): Gyms {
  const normal = leagueOf(beaten, LEVELS);
  const hard = leagueOf([], Array(LEVELS.length).fill(50), 1);
  const open = normal.medals.length === LEVELS.length;
  const tiers = hard.tiers.map((tier) => ({ ...tier, open: open && tier.open }));
  return { normal, hard: { ...hard, tiers, open } };
}

/** One leader of each medal up to that one */
export const LEADERS_BY_MEDAL = [
  'brock',
  'misty',
  'lt-surge',
  'erika',
  'koga',
  'sabrina',
  'blaine',
  'giovanni',
];

export function gymWinOf(changes: Partial<GymWin> = {}): GymWin {
  return {
    firstWin: true,
    medal: 1,
    opened: 2,
    reward: rewardOf(),
    allMedals: false,
    difficulty: 'normal',
    ...changes,
  };
}

const RIVAL = (id: string, region: string, type: LeagueRival['type'], champion = false) => ({
  id,
  region,
  type,
  champion,
});

/** Those of a draw, Bruno from the second region he is in */
export const LEAGUE_RIVALS: LeagueRival[] = [
  RIVAL('lorelei', 'kanto', 'ice'),
  RIVAL('bruno', 'johto', 'fighting'),
  RIVAL('sidney', 'hoenn', 'dark'),
  RIVAL('grimsley', 'unova', 'dark'),
  RIVAL('cynthia', 'sinnoh', null, true),
];
/** Those of the draw after it */
export const NEXT_RIVALS: LeagueRival[] = [
  RIVAL('will', 'johto', 'psychic'),
  RIVAL('agatha', 'kanto', 'ghost'),
  RIVAL('flint', 'sinnoh', 'fire'),
  RIVAL('marshal', 'unova', 'fighting'),
  RIVAL('steven', 'hoenn', 'steel', true),
];

export function runOf(changes: Partial<LeagueRun> = {}): LeagueRun {
  return {
    rivals: LEAGUE_RIVALS,
    team: [copyOf({ id: 1, pokemonId: 1, level: 62, box: null, slot: null, teamSlot: 0 })],
    wins: 0,
    battle: false,
    blocked: null,
    ...changes,
  };
}

/** What `GET /api/gyms` says with the 8 medals and, if there is one, in the middle of the league */
export function championsOf(run: LeagueRun | null = null, beaten = 0): Gyms {
  const { normal, hard } = gymsOf(...LEADERS_BY_MEDAL);
  return { hard, normal: { ...normal, league: { ...normal.league, run, beaten } } };
}

/** The hard mode open, with those leaders beaten in it and, if there is one, in the middle of its league */
export function hardGymsOf(beaten: string[] = [], run: LeagueRun | null = null): Gyms {
  const { normal } = championsOf();
  const hard = leagueOf(beaten, Array(LEVELS.length).fill(50), 1);
  return { normal, hard: { ...hard, open: true, league: { ...hard.league, run } } };
}

/** An `ActivatedRoute` of that address, which does not change */
export function routeOf(query: Params = {}, params: Params = {}, data: Data = {}) {
  const queryParamMap = convertToParamMap(query);
  const paramMap = convertToParamMap(params);
  return { snapshot: { queryParamMap, paramMap, data }, queryParamMap: of(queryParamMap) };
}

export function leagueWinOf(changes: Partial<LeagueEnd> = {}): LeagueEnd {
  return {
    won: true,
    number: 1,
    firstWin: true,
    reward: rewardOf({ money: 1500, reputation: 0, item: null }),
    champion: false,
    hallOfFame: null,
    nextRivals: null,
    difficulty: 'normal',
    ...changes,
  };
}

export function leagueLossOf(number: number): LeagueEnd {
  return leagueWinOf({
    won: false,
    number,
    firstWin: false,
    reward: null,
    nextRivals: NEXT_RIVALS,
  });
}
