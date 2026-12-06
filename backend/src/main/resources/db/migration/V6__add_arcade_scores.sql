-- What a user has done in the arcade, one row per user. The server counts it: nothing in here
-- comes from a score sent by the browser. A row is created with the first arcade capture.
CREATE TABLE arcade_scores (
    user_id     BIGINT  PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    captures    INTEGER NOT NULL DEFAULT 0 CHECK (captures >= 0),
    -- Captures in a row since the last Pokémon that got away
    streak      INTEGER NOT NULL DEFAULT 0 CHECK (streak >= 0),
    best_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_streak >= 0)
);

-- The order of the ranking: the most captures first, then the best streak
CREATE INDEX arcade_scores_ranking ON arcade_scores (captures DESC, best_streak DESC, user_id);
