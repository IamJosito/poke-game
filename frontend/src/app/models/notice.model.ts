import { AdminCurrency, AdminResource } from './admin.model';

/** What a friend answered to a trade or a gift */
export type AnswerKind = 'TRADE_ACCEPTED' | 'TRADE_REJECTED' | 'GIFT_ACCEPTED' | 'GIFT_REJECTED';

/** What a friend answered to a challenge, which is only told if it is seen at once */
export type ChallengeAnswerKind = 'CHALLENGE_ACCEPTED' | 'CHALLENGE_REJECTED';

/**
 * What an admin did to the account (gave something, or reset all its progress) or what a friend
 * answered
 */
export type NoticeKind = 'GIFT' | 'RESET' | AnswerKind;

/**
 * A notice not read yet. A GIFT brings `itemId` (a ball or a berry), `currency`, or `pokemonId`
 * and `shiny`, with `quantity` when it applies; or a whole batch in `resources`. The answer of a
 * friend brings who they are and `pokemonId`: the one received in a trade, with `evolvedTo` when it
 * evolved, or else the one that was sent.
 */
export type Notice = {
  id: number;
  createdAt: string;
  kind: NoticeKind;
  itemId?: string | null;
  currency?: AdminCurrency | null;
  quantity?: number | null;
  pokemonId?: number | null;
  shiny?: boolean | null;
  level?: number | null;
  /** What the Pokémon holds, if it brings something */
  heldItem?: string | null;
  resources?: AdminResource[] | null;
  friendId?: number | null;
  username?: string | null;
  trainerSprite?: string | null;
  evolvedTo?: number | null;
};

/** Answer of `GET /api/notices`: the unread ones, the oldest first */
export type NoticeList = { notices: Notice[] };

/** The notices of one modal: a reset, or every gift together */
export type NoticeView = { kind: 'GIFT' | 'RESET'; notices: Notice[] };
