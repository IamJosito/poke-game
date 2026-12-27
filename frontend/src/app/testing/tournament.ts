import {
  BracketBattle,
  Tournament,
  TournamentBracket,
  TournamentEnd,
  TournamentEntrant,
  TournamentRun,
} from '../models/tournament.model';
import { memberOf } from './battle';

type Rival = [TournamentEntrant['category'], string, woman?: boolean];

const RIVALS: Rival[] = [
  ['BLACK_BELT', 'Iván'],
  ['EXPERT', 'Rosa', true],
  ['YOUNGSTER', 'Ramón'],
  ['POLICEMAN', 'Marcos'],
  ['BURGLAR', 'Nico'],
  ['BUG_CATCHER', 'Pedro'],
  ['RISING_STAR', 'Hugo'],
  ['ROUGHNECK', 'Leo'],
  ['HIKER', 'Raúl'],
  ['VETERAN', 'Julio'],
  ['BLACK_BELT', 'Diego'],
  ['POLICEMAN', 'Óscar'],
  ['EXPERT', 'Tomás'],
  ['ROUGHNECK', 'Dani'],
  ['RISING_STAR', 'Pablo'],
];

/** The winners of each round, in the order of the bracket: the player always goes through */
const WINNERS = [
  [0, 3, 4, 7, 8, 10, 13, 15],
  [0, 4, 10, 13],
  [0, 13],
];

/** The bracket after that many rounds; `lost` with the player beaten in the next one */
export function bracketOf(played: number, lost = false): TournamentBracket {
  const everyone = Array.from({ length: 16 }, (_, index) => index);
  return [0, 1, 2, 3].map((round) => {
    const fighting = round === 0 ? everyone : round <= played ? WINNERS[round - 1] : null;
    return Array.from({ length: 8 >> round }, (_, battle): BracketBattle => {
      const one = fighting?.[battle * 2] ?? null;
      const two = fighting?.[battle * 2 + 1] ?? null;
      const beaten = lost && round === played && battle === 0;
      return { one, two, winner: round < played ? WINNERS[round][battle] : beaten ? two : null };
    });
  });
}

/** The one the player is in, with that many rounds won */
export function tournamentRunOf(played = 0, changes: Partial<TournamentRun> = {}): TournamentRun {
  const bracket = bracketOf(played);
  const out = new Set(
    bracket
      .flat()
      .flatMap(({ one, two, winner }) => (winner === null ? [] : [winner === one ? two : one])),
  );
  return {
    round: played + 1,
    entrants: [
      { index: 0, name: 'Ash', category: null, woman: false, player: true, out: false },
      ...RIVALS.map(([category, name, woman = false], place) => ({
        index: place + 1,
        name,
        category,
        woman,
        player: false,
        out: out.has(place + 1),
      })),
    ],
    bracket,
    rival: bracket[played][0].two!,
    team: [1, 4, 25, 2, 5, 3].map((pokemonId, index) =>
      memberOf({ pokemonId, level: 50, shiny: index === 1 }),
    ),
    earned: [0, 100, 240, 430][played],
    battle: false,
    ...changes,
  };
}

/** What `GET /api/tournament` says */
export function tournamentOf(
  run: TournamentRun | null = null,
  changes: Partial<Tournament> = {},
): Tournament {
  return {
    open: true,
    medals: 8,
    rewards: {
      rounds: [100, 140, 190],
      win: { money: 370, reputation: 150, item: { id: null, money: null } },
    },
    run,
    ...changes,
  };
}

/** How a round ended; the last one, won, is the tournament */
export function tournamentEndOf(round: number, won = true): TournamentEnd {
  const paid = [100, 140, 190, 370];
  const champion = won && round === 4;
  return {
    won,
    round,
    champion,
    money: won ? paid[round - 1] : 0,
    earned: paid.slice(0, won ? round : round - 1).reduce((total, money) => total + money, 0),
    item: champion ? { id: 'leftovers', money: null } : null,
    bracket: won ? bracketOf(Math.min(round, 3)) : bracketOf(round - 1, true),
  };
}
