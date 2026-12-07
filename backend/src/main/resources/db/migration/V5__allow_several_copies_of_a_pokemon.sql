-- A user can now catch the same Pokémon several times, except the legendary ones, which the API
-- keeps unique. Every row is still one species per user: the copies are counted.
ALTER TABLE captured_pokemons ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0);
