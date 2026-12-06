/** The answer of `GET /api/captures` for a trainer with one copy of each Pokémon */
export function capturesOf(ids: readonly number[]): {
  captures: { pokemonId: number; quantity: number }[];
} {
  return { captures: ids.map((pokemonId) => ({ pokemonId, quantity: 1 })) };
}
