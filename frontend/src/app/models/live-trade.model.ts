import {
  ChallengeAnswer,
  FriendBattle,
  FriendBattleCommand,
  WaitingBattle,
} from './friend-battle.model';
import { Friend, OfferedPokemon, ReceivedPokemon } from './friend.model';

/** A friend waits for the answer to a trade in person. The times are milliseconds */
export type LiveInvitation = { id: string; from: Friend; remainingMs: number; totalMs: number };

/** A trade that a friend called off, did not accept or did not answer */
export type LiveCancelled = { id: string; friend: Friend };

/** Answer of `GET /api/friends/live-trades` */
export type LiveSituation = {
  invitation: LiveInvitation | null;
  /** The room where the user has to be */
  room: string | null;
  cancelled: LiveCancelled[];
  /** The battle where the user has to be */
  battle: string | null;
  /** What friends have just answered to their challenges */
  answers: ChallengeAnswer[];
};

/** A copy on the table. `copyId` is only known for one's own */
export type LiveOffer = OfferedPokemon & {
  copyId: number | null;
  ability: string;
  /** Whether it evolves when traded */
  evolves: boolean;
};

/** One side of the table; `pokemon` is `null` until they choose one */
export type LiveSide = { pokemon: LiveOffer | null; confirmed: boolean; connected: boolean };

/** Everything the room shows: it comes whole with each change */
export type LiveTable = {
  room: string;
  /** Changes with the offers: confirming says which ones were on screen */
  revision: number;
  friend: Friend;
  mine: LiveSide;
  theirs: LiveSide;
};

export type LiveTraded = { friend: Friend; sent: OfferedPokemon; received: ReceivedPokemon };

export type LiveErrorCode =
  | 'INVALID'
  | 'NO_ROOM'
  | 'ALREADY_OPEN'
  | 'COPY_NOT_AVAILABLE'
  | 'OFFER_CHANGED'
  | 'NOTHING_OFFERED'
  | 'TOO_LATE'
  | 'NOT_ALLOWED'
  | 'FAILED';

/** What the server says in a room */
export type LiveEvent =
  | { type: 'ping' }
  | ({ type: 'trade' } & LiveTable)
  | ({ type: 'traded' } & LiveTraded)
  | ({ type: 'waiting' } & WaitingBattle)
  | ({ type: 'battle' } & FriendBattle)
  | { type: 'cancelled' }
  | { type: 'error'; code: LiveErrorCode };

/** What the browser says once it is in a room */
export type LiveCommand =
  | { type: 'offer'; copyId: number }
  | { type: 'confirm'; revision: number }
  | { type: 'cancel' }
  | FriendBattleCommand;
