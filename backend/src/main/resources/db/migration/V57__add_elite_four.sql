-- The battles against the Elite Four and the Champion wait on their own too, as those of the gyms do
ALTER TABLE battles DROP CONSTRAINT battles_mode_check;
ALTER TABLE battles ADD CONSTRAINT battles_mode_check CHECK (mode IN ('story', 'arcade', 'wild', 'gym', 'league'));
DROP INDEX battles_one_per_user;
CREATE UNIQUE INDEX battles_one_per_user ON battles (user_id) WHERE mode NOT IN ('gym', 'league');
CREATE UNIQUE INDEX battles_one_league_per_user ON battles (user_id) WHERE mode = 'league';

-- The five battles in a row a user is in the middle of: the rivals drawn, as region/id and in order, the copies
-- that fight all of them and how many are won. It is gone once the Champion is beaten or the user leaves it.
CREATE TABLE league_runs (
    user_id    BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    difficulty VARCHAR(8)   NOT NULL CHECK (difficulty IN ('normal', 'hard')),
    rivals     VARCHAR(200) NOT NULL,
    copy_ids   VARCHAR(160) NOT NULL,
    wins       INTEGER      NOT NULL DEFAULT 0 CHECK (wins BETWEEN 0 AND 4),
    started_at TIMESTAMPTZ  NOT NULL,
    PRIMARY KEY (user_id, difficulty)
);

-- Which of the five battles each user has ever won, whoever the rival was: the row is what tells the first win,
-- so starting again does not pay it twice.
CREATE TABLE league_wins (
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    difficulty VARCHAR(8)  NOT NULL CHECK (difficulty IN ('normal', 'hard')),
    number     INTEGER     NOT NULL CHECK (number BETWEEN 1 AND 5),
    won_at     TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, difficulty, number)
);

-- An entry for each time the Champion is beaten, with the team as it was then, which nothing changes later
CREATE TABLE hall_of_fame (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    difficulty VARCHAR(8)   NOT NULL CHECK (difficulty IN ('normal', 'hard')),
    rivals     VARCHAR(200) NOT NULL,
    team       TEXT         NOT NULL,
    entered_at TIMESTAMPTZ  NOT NULL
);
CREATE INDEX hall_of_fame_user_id_idx ON hall_of_fame (user_id);
