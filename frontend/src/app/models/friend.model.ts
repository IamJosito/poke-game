import { PokemonCopy } from './capture.model';
import { Challenge } from './friend-battle.model';
import { HallOfFame } from './gym.model';
import { Reputation } from './reputation.model';

/** What a friend is doing, by the screen they have open; any other screen has none */
export type FriendActivity = 'battle' | 'circle' | 'memory' | 'reflex' | 'story';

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
  /** Only in the list of friends: the group they are in, or null for «General» */
  groupId?: number | null;
  /** Only in the list of friends: what they are doing; null when offline or in any other screen */
  activity?: FriendActivity | null;
  /** Only in the list of friends, ISO 8601: null while online, when they hide it or it is not known */
  lastSeen?: string | null;
};

/** A group that the player made for their friends; only they see it */
export type FriendGroup = { id: number; name: string };

/** Answer of `GET /api/friends`, by name */
export type FriendList = {
  friends: Friend[];
  /** How many friends anyone can have */
  limit: number;
  /** In order, without «General» */
  groups: FriendGroup[];
};

/** A request received and not answered yet */
export type FriendRequest = { id: number; from: Friend; createdAt: string };

/** What a friend sees of a copy sent to them */
export type OfferedPokemon = { pokemonId: number; shiny: boolean; level: number };

/** A copy that a friend offers for one of the species `wantedPokemonId` */
export type TradeOffer = {
  id: number;
  from: Friend;
  pokemon: OfferedPokemon;
  wantedPokemonId: number;
  createdAt: string;
};

export type GiftOffer = { id: number; from: Friend; pokemon: OfferedPokemon; createdAt: string };

/** A trade, or a gift when `wantedPokemonId` is null, that a friend has not answered */
export type SentOffer = {
  id: number;
  to: Friend;
  pokemon: OfferedPokemon;
  wantedPokemonId: number | null;
  createdAt: string;
};

/** The two things a friend can be sent, as their addresses in the API call them */
export type OfferKind = 'trades' | 'gifts';

/** The copy that arrived, and what it was before when the trade made it evolve */
export type ReceivedPokemon = { copy: PokemonCopy; evolvedFrom: number | null };

/** Answer of `GET /api/friends/inbox`. `count` is how many wait for an answer, without the sent ones */
export type FriendInbox = {
  count: number;
  friendRequests: FriendRequest[];
  trades: TradeOffer[];
  gifts: GiftOffer[];
  sent: SentOffer[];
  challenges: Challenge[];
};

/** Who was asked, or the new friend when they had asked first */
export type AddedFriend = { requested: string | null; friend: Friend | null };

/** Answer of `GET /api/friends/{id}/card`: what the trainer card of a friend shows */
export type FriendCard = {
  id: number;
  username: string;
  createdAt: string;
  trainerSprite: string | null;
  cardStyle: string | null;
  /** How many species they have */
  caught: number;
  /** The species caught most recently, the latest first, six at most */
  team: number[];
  /** The numbers of the gym medals they have won, from 1 */
  medals: number[];
  reputation: Reputation;
  /** Missing until they beat the Champion */
  hallOfFame?: HallOfFame;
  /** The same two of the hard mode */
  hardMedals: number[];
  hardHallOfFame?: HallOfFame;
};
