-- The Workshop recipes each user unlocked. The Poké Ball one is unlocked for everybody, without a row.
CREATE TABLE unlocked_recipes (
    user_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    ball_id VARCHAR(32) NOT NULL,
    PRIMARY KEY (user_id, ball_id)
);
