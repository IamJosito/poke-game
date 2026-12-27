-- The starter each user chose, once: a user without one is asked for it when they enter, also those
-- who already have Pokémon. The copy may be released or traded later; the choice stays.
CREATE TABLE starter_choices (
    user_id    BIGINT      PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    pokemon_id INTEGER     NOT NULL,
    chosen_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
