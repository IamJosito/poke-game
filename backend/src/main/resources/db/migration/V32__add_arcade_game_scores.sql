-- The best streak of each user in each arcade minigame, which its ranking is ordered by. The
-- rankings start empty: streaks from before do not say which minigame they were made in.
CREATE TABLE arcade_game_scores (
    user_id     BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    game        VARCHAR(16) NOT NULL,
    best_streak INTEGER     NOT NULL CHECK (best_streak > 0),
    PRIMARY KEY (user_id, game)
);

CREATE INDEX arcade_game_scores_ranking ON arcade_game_scores (game, best_streak DESC, user_id);

-- The minigame of the game being played (null between games) and whether it has beaten the record
ALTER TABLE arcade_scores ADD COLUMN game VARCHAR(16);
ALTER TABLE arcade_scores ADD COLUMN game_new_record BOOLEAN NOT NULL DEFAULT FALSE;
