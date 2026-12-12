import { Reward } from './wallet.model';

/** How many copies of a Pokémon the trainer has; the answer of `DELETE /api/captures/:id` */
export type Capture = {
  /** National Pokédex number */
  pokemonId: number;
  quantity: number;
};

/** A capture of the story mode, with what the server paid for it; the answer of `PUT /api/captures/:id` */
export type CaptureReward = Capture & Reward;

/** Response of `GET /api/captures` */
export type CaptureList = {
  captures: Capture[];
};

/** One copy of a Pokémon and its slot in the Boxes, as `GET /api/captures/copies` lists it */
export type PokemonCopy = {
  id: number;
  /** National Pokédex number */
  pokemonId: number;
  /** ISO date of the capture */
  capturedAt: string;
  /** Box number, starting at 1 */
  box: number;
  /** Slot inside the box, starting at 0 and counting rows from the top left */
  slot: number;
  /** A protected copy cannot be released until the protection is taken off */
  protected: boolean;
  /** Missing in copies caught before shiny ones were kept, which are not shiny */
  shiny?: boolean;
  /** Working in the farm, so it cannot be released or moved; only accounts have it */
  working?: boolean;
};

/** Response of `GET /api/captures/copies`, in the order of the Boxes */
export type CopyList = {
  copies: PokemonCopy[];
  /** How many slots a box has */
  boxSize: number;
};
