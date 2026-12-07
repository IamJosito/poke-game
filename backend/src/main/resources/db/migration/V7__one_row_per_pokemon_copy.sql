-- Every copy of a Pokémon is now its own row, so it can have its own place in the Box (and, later,
-- a nickname, a favourite mark or a sale). Until now a row was a species with a quantity.
--
-- A Box holds 30 slots: box_number starts at 1 and box_slot goes from 0 to 29, row by row.
CREATE TABLE pokemon_copies (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    pokemon_id  INTEGER     NOT NULL CHECK (pokemon_id > 0),
    captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    box_number  INTEGER     NOT NULL CHECK (box_number > 0),
    box_slot    INTEGER     NOT NULL CHECK (box_slot BETWEEN 0 AND 29),
    -- A slot holds a single Pokémon
    UNIQUE (user_id, box_number, box_slot)
);

CREATE INDEX pokemon_copies_pokemon ON pokemon_copies (user_id, pokemon_id);

-- The legendary Pokémon (Articuno, Zapdos, Moltres, Mewtwo and Mew) stay unique per user
CREATE UNIQUE INDEX pokemon_copies_unique_legendary
    ON pokemon_copies (user_id, pokemon_id)
    WHERE pokemon_id IN (144, 145, 146, 150, 151);

-- Each quantity becomes that many copies (a legendary is never more than one), all with the date of
-- the first capture because the older ones were not recorded. They are placed in the first free
-- slots of the user's Boxes in Pokédex order, which is how the Pokédex listed them.
INSERT INTO pokemon_copies (user_id, pokemon_id, captured_at, box_number, box_slot)
WITH expanded AS (
    SELECT c.user_id, c.pokemon_id, c.captured_at, n
    FROM captured_pokemons c
        CROSS JOIN LATERAL generate_series(
            1,
            CASE WHEN c.pokemon_id IN (144, 145, 146, 150, 151) THEN 1 ELSE c.quantity END
        ) AS n
),
placed AS (
    SELECT user_id, pokemon_id, captured_at,
           row_number() OVER (PARTITION BY user_id ORDER BY pokemon_id, n) - 1 AS position
    FROM expanded
)
SELECT user_id, pokemon_id, captured_at, position / 30 + 1, position % 30
FROM placed
ORDER BY user_id, position;

DROP TABLE captured_pokemons;
