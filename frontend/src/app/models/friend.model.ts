import { Reputation } from './reputation.model';

/** Someone in the friends panel */
export type Friend = {
  id: number;
  username: string;
  /** `null` until they choose one */
  trainerSprite: string | null;
  /** Whether they have the app open */
  online: boolean;
  /** Level of their reputation */
  level: number;
};

/** Answer of `GET /api/friends`, by name */
export type FriendList = {
  friends: Friend[];
  /** How many friends anyone can have */
  limit: number;
};

/** A request received and not answered yet */
export type FriendRequest = { id: number; from: Friend; createdAt: string };

/** Answer of `GET /api/friends/inbox`: what waits for an answer, and how many there are */
export type FriendInbox = { count: number; friendRequests: FriendRequest[] };

/** Who was asked, or the new friend when they had asked first */
export type AddedFriend = { requested: string | null; friend: Friend | null };

/** Answer of `GET /api/friends/{id}/card`: what the trainer card of a friend shows */
export type FriendCard = {
  id: number;
  username: string;
  createdAt: string;
  trainerSprite: string | null;
  cardStyle: string | null;
  pokedollars: number;
  /** How many species they have */
  caught: number;
  /** The species caught most recently, the latest first, six at most */
  team: number[];
  reputation: Reputation;
};
