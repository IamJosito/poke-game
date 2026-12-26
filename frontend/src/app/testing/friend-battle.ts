import { BattleGains, Challenge, FriendBattle, VersusView } from '../models/friend-battle.model';
import { battleOf } from './battle';
import { BROCK } from './friends';

export function challengeOf(changes: Partial<Challenge> = {}): Challenge {
  return {
    id: 'challenge',
    from: BROCK,
    mode: 'even',
    createdAt: '2026-12-22T10:00:00Z',
    noticeMs: 10_000,
    ...changes,
  };
}

/** What beating Brock gives, or losing to him */
export function gainsOf(won: boolean, changes: Partial<BattleGains> = {}): BattleGains {
  return {
    money: won ? 150 : 0,
    reputation: won ? 40 : 0,
    wallet: { pokedollars: 7374, shinyTokens: 0 },
    standing: { level: 3, points: 87, next: 120 },
    pokemon: [],
    wins: 9,
    losses: 6,
    ...changes,
  };
}

/** A battle against Brock that has been gone back to; with `events`, one that goes on */
export function friendBattleOf(
  changes: Partial<FriendBattle> = {},
  view: Partial<VersusView> = {},
): FriendBattle {
  const { player, rival } = battleOf();
  return {
    room: 'battle',
    version: 1,
    mode: 'even',
    friend: BROCK,
    view: { turn: 1, phase: 'CHOOSING', choosing: true, player, rival, ...view },
    events: null,
    chosen: false,
    remainingMs: 42_000,
    totalMs: 60_000,
    forfeit: null,
    gains: null,
    ...changes,
  };
}
