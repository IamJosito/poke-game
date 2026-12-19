import { Rarity } from '../Minigames/rarity';

/** The balance of a wallet; the answer of `GET /api/wallet` */
export type Wallet = {
  pokedollars: number;
  /** A rare currency, earned by catching shiny Pokémon */
  shinyTokens: number;
};

/**
 * What one event paid, worked out by the server; `firstCaptureBonus` and `berryBonus` are already
 * in `pokedollars`. A capture says the `rarity` it was paid for, and `arcade` marks an arcade
 * capture.
 */
export type Earnings = {
  pokedollars: number;
  shinyTokens: number;
  firstCaptureBonus: number;
  /** What the berry working added to the capture */
  berryBonus?: number;
  /** What the throw effect of the ball added to the capture, already in `pokedollars` */
  effectBonus?: number;
  rarity?: Rarity | null;
  arcade?: boolean;
};

/** What something paid and the balance after it */
export type Reward = {
  earned: Earnings;
  wallet: Wallet;
};

/** A reward for a visitor without an account, with the signed wallet their browser keeps */
export type GuestReward = Reward & {
  token: string;
  /** Only the arcade says it: what the next capture of the game pays */
  nextReward?: number;
};

/** A visitor's wallet as this browser keeps it; only `token` counts for the server */
export type GuestWallet = Wallet & {
  token: string;
};

export const EMPTY_WALLET: Wallet = { pokedollars: 0, shinyTokens: 0 };

/** The most a wallet can hold, in the whole game */
export const POKEDOLLARS_MAX = 999_999;
export const SHINY_TOKENS_MAX = 999;
