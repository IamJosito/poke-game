-- What the wild Pokémon of an encounter holds, decided when it is met; the user gets it with the catch
ALTER TABLE encounters ADD COLUMN held_item VARCHAR(32);

-- The rare item to choose at some levels of reputation, apart from the reward of the level. The
-- options, separated by commas, are kept so asking again does not change them. A settled one without
-- a chosen item was paid in money, as the user had every rare one.
CREATE TABLE reputation_rare_choices (
    user_id     BIGINT  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    level       INTEGER NOT NULL CHECK (level BETWEEN 1 AND 100),
    options     TEXT    NOT NULL,
    chosen_item VARCHAR(32),
    settled_at  TIMESTAMPTZ,
    PRIMARY KEY (user_id, level)
);
