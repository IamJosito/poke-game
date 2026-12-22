import { HttpTestingController } from '@angular/common/http/testing';
import { Friend, FriendCard, FriendRequest } from '../models/friend.model';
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
export const BRENDAN_REQUEST: FriendRequest = {
  id: 9,
  from: BRENDAN,
  createdAt: '2026-12-22T10:00:00Z',
};

export const BROCK_CARD: FriendCard = {
  id: 2,
  username: 'Brock',
  createdAt: '2026-12-01T10:00:00Z',
  trainerSprite: 'brock',
  cardStyle: 'journal',
  pokedollars: 1234,
  caught: 8,
  team: [3, 1],
  reputation: { level: 3, points: 47, next: 120 },
};

/** Lets every answer already sent reach the store */
export const settleFriends = () => new Promise((resolve) => setTimeout(resolve));

/** Answers the request for the friends and the one for what waits */
export async function flushFriends(
  http: HttpTestingController,
  friends: Friend[] = [],
  friendRequests: FriendRequest[] = [],
): Promise<void> {
  http.expectOne(FRIENDS_URL).flush({ friends, limit: 50 });
  http.expectOne(FRIEND_INBOX_URL).flush({ count: friendRequests.length, friendRequests });
  await settleFriends();
}
