-- The battles between two friends that were fought, or that one of them gave up once begun. The room
-- is the one it was played in, so the same battle is never written, nor paid, twice.
CREATE TABLE friend_battles (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    room      VARCHAR(36) NOT NULL UNIQUE,
    mode      VARCHAR(8)  NOT NULL CHECK (mode IN ('normal', 'even')),
    winner_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    loser_id  BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Whether the loser gave it up or did not come back
    forfeit   BOOLEAN     NOT NULL,
    ended_at  TIMESTAMPTZ NOT NULL,
    CHECK (winner_id <> loser_id)
);

CREATE INDEX friend_battles_winner ON friend_battles (winner_id, loser_id);
CREATE INDEX friend_battles_loser ON friend_battles (loser_id, winner_id);

-- The copies that are fighting a friend right now. The battle itself is only in memory, so each row
-- counts until held_until, which every turn puts off: whatever happens to the API, they end up free.
CREATE TABLE friend_battle_copies (
    room       VARCHAR(36) NOT NULL,
    copy_id    BIGINT      NOT NULL REFERENCES pokemon_copies (id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    held_until TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (room, copy_id)
);

CREATE INDEX friend_battle_copies_user ON friend_battle_copies (user_id);
CREATE INDEX friend_battle_copies_copy ON friend_battle_copies (copy_id);
