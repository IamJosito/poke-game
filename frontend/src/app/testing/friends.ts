import { HttpTestingController } from '@angular/common/http/testing';
import {
  Friend,
  FriendCard,
  FriendGroup,
  FriendInbox,
  FriendRequest,
  GiftOffer,
  SentOffer,
  TradeOffer,
} from '../models/friend.model';
import { FRIEND_INBOX_URL, FRIENDS_URL } from '../services/friend.service';

export const BROCK: Friend = {
  id: 2,
  username: 'Brock',
  trainerSprite: 'brock',
  online: true,
  level: 15,
};
export const DAWN: Friend = {
  id: 3,
  username: 'Dawn',
  trainerSprite: null,
  online: false,
  level: 12,
};
export const BRENDAN: Friend = {
  id: 4,
  username: 'Brendan',
  trainerSprite: 'brendan',
  online: true,
  level: 3,
};
export const RIVALS: FriendGroup = { id: 5, name: 'Rivals' };
export const FAVOURITES: FriendGroup = { id: 6, name: 'Favourites' };

export const BRENDAN_REQUEST: FriendRequest = {
  id: 9,
  from: BRENDAN,
  createdAt: '2026-12-22T10:00:00Z',
};

/** Brock offers a Haunter for a Pikachu */
export const BROCK_TRADE: TradeOffer = {
  id: 21,
  from: BROCK,
  pokemon: { pokemonId: 93, shiny: false, level: 31 },
  wantedPokemonId: 25,
  createdAt: '2026-12-22T10:00:00Z',
};
export const DAWN_GIFT: GiftOffer = {
  id: 22,
  from: DAWN,
  pokemon: { pokemonId: 133, shiny: true, level: 24 },
  createdAt: '2026-12-22T11:00:00Z',
};
export const SENT_TRADE: SentOffer = {
  id: 23,
  to: BROCK,
  pokemon: { pokemonId: 67, shiny: false, level: 31 },
  wantedPokemonId: 131,
  createdAt: '2026-12-22T12:00:00Z',
};
export const SENT_GIFT: SentOffer = {
  id: 24,
  to: DAWN,
  pokemon: { pokemonId: 133, shiny: false, level: 22 },
  wantedPokemonId: null,
  createdAt: '2026-12-22T13:00:00Z',
};

/** An inbox with only what a test cares about */
export function inboxOf(parts: Partial<FriendInbox> = {}): FriendInbox {
  const inbox = { friendRequests: [], trades: [], gifts: [], sent: [], challenges: [], ...parts };
  const { friendRequests, trades, gifts, challenges } = inbox;
  const count = friendRequests.length + trades.length + gifts.length + challenges.length;
  return { count, ...inbox };
}

export const BROCK_CARD: FriendCard = {
  id: 2,
  username: 'Brock',
  createdAt: '2026-12-01T10:00:00Z',
  trainerSprite: 'brock',
  cardStyle: 'journal',
  caught: 8,
  team: [3, 1],
  medals: [1, 2],
  hardMedals: [],
  reputation: { level: 3, points: 47, next: 120 },
};

/** Lets every answer already sent reach the store */
export const settleFriends = () => new Promise((resolve) => setTimeout(resolve));

/** Answers the request for the friends and the one for what waits */
export async function flushFriends(
  http: HttpTestingController,
  friends: Friend[] = [],
  friendRequests: FriendRequest[] = [],
  offers: Partial<FriendInbox> = {},
  groups: FriendGroup[] = [],
): Promise<void> {
  http.expectOne(FRIENDS_URL).flush({ friends, limit: 50, groups });
  http.expectOne(FRIEND_INBOX_URL).flush(inboxOf({ friendRequests, ...offers }));
  await settleFriends();
}
