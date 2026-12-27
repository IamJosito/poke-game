-- The battles of the tournament wait on their own too, as those of the gyms and the league do. The Pokémon that fight
-- them are lent, so they have no copies.
ALTER TABLE battles DROP CONSTRAINT battles_mode_check;
ALTER TABLE battles ALTER COLUMN mode TYPE VARCHAR(10);
ALTER TABLE battles ADD CONSTRAINT battles_mode_check
    CHECK (mode IN ('story', 'arcade', 'wild', 'gym', 'league', 'tournament'));
DROP INDEX battles_one_per_user;
CREATE UNIQUE INDEX battles_one_per_user ON battles (user_id) WHERE mode NOT IN ('gym', 'league', 'tournament');
CREATE UNIQUE INDEX battles_one_tournament_per_user ON battles (user_id) WHERE mode = 'tournament';

-- The tournament a user is in the middle of, as JSON: the 16 entrants with their teams, who won each battle played
-- and the money paid so far. It is gone once it is won, lost or left.
CREATE TABLE tournament_runs (
    user_id    BIGINT      PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    state      TEXT        NOT NULL,
    started_at TIMESTAMPTZ NOT NULL
);

-- How many tournaments each user has won: only the first one gives all of the reputation
CREATE TABLE tournament_wins (
    user_id BIGINT  PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    times   INTEGER NOT NULL CHECK (times > 0)
);
