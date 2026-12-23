import { BattleAction, BattleEvent, BattleTeam, Battle, SideId } from './battle.model';
import { Friend } from './friend.model';

/** With the team of each one as it is, or with saved teams of level 50 */
export type FriendBattleMode = 'normal' | 'even';

/** A challenge to answer. `noticeMs` is how long its notice still is on screen, 0 when it is not */
export type Challenge = {
  id: string;
  from: Friend;
  mode: FriendBattleMode;
  createdAt: string;
  noticeMs: number;
};

/** What a friend has just answered to a challenge */
export type ChallengeAnswer = { id: string; friend: Friend; accepted: boolean };

/** A battle as its player sees it: they are always the `player` */
export type VersusView = Pick<Battle, 'turn' | 'phase' | 'outcome' | 'weather' | 'terrain'> & {
  /** Whether they have something to choose now */
  choosing: boolean;
  player: BattleTeam;
  rival: BattleTeam;
};

/** What the server says of a battle against a friend: when it starts, with each turn and at the end */
export type FriendBattle = {
  room: string;
  /** Grows by one each time the battle goes on */
  version: number;
  mode: FriendBattleMode;
  friend: Friend;
  view: VersusView;
  /** What has just happened; `null` on coming back */
  events: BattleEvent[] | null;
  /** Whether they have chosen already */
  chosen: boolean;
  /** What is left of the turn, and how long it is, in milliseconds */
  remainingMs: number;
  totalMs: number;
  /** Who gave it up or did not come back */
  forfeit: SideId | null;
};

/** A battle that starts as soon as the friend arrives */
export type WaitingBattle = Pick<FriendBattle, 'room' | 'mode' | 'friend'>;

/** What the browser says in a battle */
export type FriendBattleCommand =
  { type: 'act'; version: number; action: BattleAction } | { type: 'forfeit' };
