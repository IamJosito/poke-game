-- The battle of each user, one at a time: starting another one replaces it. The server plays it, so
-- nothing in here comes from a value sent by the browser.
CREATE TABLE battles (
    id       BIGSERIAL    PRIMARY KEY,
    user_id  BIGINT       NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
    mode     VARCHAR(8)   NOT NULL CHECK (mode IN ('story', 'arcade')),
    -- Goes up with every turn, so the same one is never played twice
    version  INTEGER      NOT NULL DEFAULT 1,
    -- The copy of each member of the player's team, by position, separated by commas
    copy_ids VARCHAR(160) NOT NULL,
    -- The state of the battle engine, as JSON
    state    TEXT         NOT NULL
);

-- Story battles won in a row, apart from the capture streaks
ALTER TABLE reputation ADD COLUMN battle_streak INTEGER NOT NULL DEFAULT 0 CHECK (battle_streak >= 0);
