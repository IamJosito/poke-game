-- Battles against the gym leaders. They wait on their own: starting one leaves the one of the other modes as
-- it was, and the other way round, so a user has at most one of each.
ALTER TABLE battles DROP CONSTRAINT battles_mode_check;
ALTER TABLE battles ADD CONSTRAINT battles_mode_check CHECK (mode IN ('story', 'arcade', 'wild', 'gym'));
ALTER TABLE battles DROP CONSTRAINT battles_user_id_key;
CREATE UNIQUE INDEX battles_one_per_user ON battles (user_id) WHERE mode <> 'gym';
CREATE UNIQUE INDEX battles_one_gym_per_user ON battles (user_id) WHERE mode = 'gym';

-- The leaders each user has beaten in each difficulty, once however many times they do it: the row is what tells the
-- first win. The medals come from here, as any leader of one gives it.
CREATE TABLE gym_wins (
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    difficulty VARCHAR(8)  NOT NULL CHECK (difficulty IN ('normal', 'hard')),
    leader     VARCHAR(20) NOT NULL,
    won_at     TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, difficulty, leader)
);
