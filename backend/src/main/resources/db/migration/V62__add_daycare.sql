-- The couples of Pokémon each user has left at the daycare, in the slot they take, and the battles won
-- towards their next egg.
CREATE TABLE daycare_pairs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    slot INTEGER NOT NULL CHECK (slot > 0),
    first_copy_id BIGINT NOT NULL UNIQUE REFERENCES pokemon_copies (id) ON DELETE CASCADE,
    second_copy_id BIGINT NOT NULL UNIQUE REFERENCES pokemon_copies (id) ON DELETE CASCADE,
    wins INTEGER NOT NULL DEFAULT 0,
    UNIQUE (user_id, slot)
);

-- The egg of a couple, with what will hatch from it already decided, and the battles won towards it.
CREATE TABLE daycare_eggs (
    pair_id BIGINT PRIMARY KEY REFERENCES daycare_pairs (id) ON DELETE CASCADE,
    hatchling TEXT NOT NULL,
    wins INTEGER NOT NULL DEFAULT 0,
    battles_needed INTEGER NOT NULL CHECK (battles_needed > 0)
);

ALTER TABLE pokemon_copies ADD COLUMN from_daycare BOOLEAN NOT NULL DEFAULT FALSE;

-- A Phione (489) hatched at the daycare may repeat one the user has, and no other legendary may
DROP INDEX pokemon_copies_unique_legendary;
CREATE UNIQUE INDEX pokemon_copies_unique_legendary
    ON pokemon_copies (user_id, pokemon_id)
    WHERE legendary AND NOT from_reward AND NOT from_friend AND NOT (from_daycare AND pokemon_id = 489);
