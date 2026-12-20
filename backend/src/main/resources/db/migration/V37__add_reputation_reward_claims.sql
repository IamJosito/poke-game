-- The rewards of the reputation levels a user already claimed: each one is given once.
CREATE TABLE reputation_reward_claims (
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    level      INTEGER     NOT NULL CHECK (level BETWEEN 1 AND 100),
    claimed_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, level)
);

-- The legendaries of the last reward are given even to who already has one of them, so those copies
-- are left out of the index that keeps the others unique
ALTER TABLE pokemon_copies ADD COLUMN from_reward BOOLEAN NOT NULL DEFAULT FALSE;

DROP INDEX pokemon_copies_unique_legendary;
CREATE UNIQUE INDEX pokemon_copies_unique_legendary
    ON pokemon_copies (user_id, pokemon_id)
    WHERE pokemon_id IN (144, 145, 146, 150, 151) AND NOT from_reward;
