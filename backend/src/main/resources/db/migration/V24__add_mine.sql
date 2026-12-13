-- The mine of each user: its energy and pickaxes. Pickaxes are unlocked in order, so the level of
-- the best one says which are owned.
CREATE TABLE mines (
    user_id       BIGINT      PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    energy        INTEGER     NOT NULL CHECK (energy BETWEEN 0 AND 100),
    energy_at     TIMESTAMPTZ NOT NULL,
    pickaxe_level INTEGER     NOT NULL CHECK (pickaxe_level BETWEEN 0 AND 5),
    equipped      INTEGER     NOT NULL CHECK (equipped BETWEEN 0 AND pickaxe_level)
);

-- The expedition a user has open, with its board as JSON
CREATE TABLE mine_expeditions (
    user_id BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    board   TEXT   NOT NULL
);

-- The materials a user has dug up, whose names the mine shows
CREATE TABLE mine_discoveries (
    user_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    item_id VARCHAR(32) NOT NULL,
    PRIMARY KEY (user_id, item_id)
);
