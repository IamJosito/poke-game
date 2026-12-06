/** How many copies of a Pokémon the trainer has; the answer of `PUT` and `DELETE /api/captures/:id` */
export type Capture = {
  /** National Pokédex number */
  pokemonId: number;
  quantity: number;
};

/** Response of `GET /api/captures` */
export type CaptureList = {
  captures: Capture[];
};
