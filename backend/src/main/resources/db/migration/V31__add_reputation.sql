-- The reputation of a user, one row per user, created with their first reputation event. The server
-- counts it: nothing in here comes from a value sent by the browser.
CREATE TABLE reputation (
    user_id      BIGINT  PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    -- 1 to 100
    level        INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),
    -- Points inside the current level
    points       INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
    -- Points kept while the level waits for a medal, applied when one is won
    saved        INTEGER NOT NULL DEFAULT 0 CHECK (saved >= 0),
    -- Captures in a row of the story mode, which has its own streak apart from the arcade
    story_streak INTEGER NOT NULL DEFAULT 0 CHECK (story_streak >= 0)
);
