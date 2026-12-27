import { GymLeader, GymLeague, GymReward, Gyms, GymWin } from '../models/gym.model';
import { GYM_LEADERS } from '../Trainer/catalog/rivals';

/** The lowest level of the leaders of each medal */
const LEVELS = [11, 17, 22, 28, 33, 38, 42, 46];

export function rewardOf(changes: Partial<GymReward> = {}): GymReward {
  return { money: 1000, reputation: 40, item: { id: 'rock-gem', money: null }, ...changes };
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
