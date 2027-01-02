import { Rarity } from '../Minigames/rarity';
import { PokemonType } from './pokemon-detail.model';
import { ReputationReward } from './reputation.model';
import { Reward } from './wallet.model';

/** How many copies of a Pokémon the trainer has; the answer of `DELETE /api/captures/:id` */
export type Capture = {
  /** National Pokédex number */
  pokemonId: number;
  quantity: number;
  /** What releasing gave, with the recycling */
  recycled?: Recycled;
};

/** The materials given for the released Pokémon, and how many gave none for lack of room */
export type Recycled = { materials: { itemId: string; quantity: number }[]; lost: number };

/** The wild Pokémon the server made for the story mode; the answer of `POST /api/encounters` */
export type Encounter = {
  encounterId: string;
  pokemonId: number;
  level: number;
  shiny: boolean;
  rarity: Rarity;
  types: PokemonType[];
  /** What tells the encounters of a visitor from those of others */
  guestId?: string;
};

/** The item a wild Pokémon held; `money` is what it paid when the trainer already had it */
export type CaughtItem = { id: string; money: number | null };

/**
 * What catching an encounter did; the answer of `PUT /api/captures/encounter/:id`. An account is
 * paid even when it is not saved, because the Boxes are full; a visitor is not paid.
 */
export type CaptureResult = Partial<Reward> &
  ReputationReward & {
    saved: boolean;
    copy: PokemonCopy | null;
    /** Copies of its species the account has; `null` without one */
    quantity: number | null;
    /** Already in the Bag, or paid; `null` when it held none, as those of a visitor */
    heldItem?: CaughtItem | null;
  };

/** Response of `GET /api/captures` */
export type CaptureList = {
  captures: Capture[];
};

export type StatValues = {
  hp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
};

/** One copy of a Pokémon and its slot in the Boxes, as `GET /api/captures/copies` lists it */
export type PokemonCopy = {
  id: number;
  /** National Pokédex number */
  pokemonId: number;
  /** ISO date of the capture */
  capturedAt: string;
  /** Box number, starting at 1; null while it is in the team */
  box: number | null;
  /** Slot inside the box, starting at 0 and counting rows from the top left; null in the team */
  slot: number | null;
  /** Place in the team, 0 to 5, where the first ones fight first; null while it is in the Boxes */
  teamSlot: number | null;
  /** A protected copy cannot be released until the protection is taken off */
  protected: boolean;
  shiny?: boolean;
  /** Working in the farm or left at the daycare, so it cannot be released or moved; only accounts have it */
  working?: boolean;
  /** It is working because it is at the daycare, not on the farm */
  atDaycare?: boolean;
  /** In a trade or a gift a friend has not answered: as a protected one, and it cannot be used */
  reserved?: boolean;
  level: number;
  experience: number;
  experienceToNext: number;
  nickname: string | null;
  /** Slug, as PokeAPI names it, like the ability and the moves */
  nature: string;
  ability: string;
  gender: 'male' | 'female' | null;
  statPoints: StatValues;
  freeStatPoints: number;
  stats: StatValues & { total: number };
  moves: { id: string; pp: number }[];
  /** The item it holds, by its PokeAPI name; the copies of a visitor hold none */
  heldItem?: string | null;
  originalTrainer: string | null;
  fromAdmin: boolean;
  currentTrainer: string | null;
};

/** Protected, or reserved for a friend: it shows the lock and cannot be released */
export const isLocked = (copy: PokemonCopy): boolean => copy.protected || !!copy.reserved;

/** The most Pokémon a team holds */
export const TEAM_SIZE = 6;

/** The longest nickname of a copy */
export const NICKNAME_MAX = 20;

/** Response of `GET /api/captures/copies`: the team in its order, then the order of the Boxes */
export type CopyList = {
  copies: PokemonCopy[];
  /** How many slots a box has */
  boxSize: number;
  /** How many boxes there are */
  boxes: number;
  /** What releasing gave, with the recycling */
  recycled?: Recycled;
};
