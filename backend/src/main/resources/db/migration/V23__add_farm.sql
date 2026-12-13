-- The Apricorn farm of each user: seven trees, one per colour, and the copies working in it.
CREATE TABLE farm_trees (
    user_id  BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    slot     INTEGER     NOT NULL CHECK (slot BETWEEN 0 AND 6),
    ready_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, slot)
);

-- A copy works in a single place, so it is the key. The id keeps the order they were hired in.
CREATE TABLE farm_workers (
    copy_id BIGINT PRIMARY KEY REFERENCES pokemon_copies (id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    id      BIGINT GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX farm_workers_user ON farm_workers (user_id);
