-- The throw effect each user put on each kind of Poké Ball. A ball without a row throws with the
-- default effect (the one of the Poké Ball).
CREATE TABLE ball_throws (
    user_id   BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    ball_type VARCHAR(32) NOT NULL,
    effect_id VARCHAR(32) NOT NULL,
    PRIMARY KEY (user_id, ball_type)
);
