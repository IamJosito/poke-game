import { Challenge, FriendBattle, VersusView } from '../models/friend-battle.model';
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
    ...changes,
  };
}
