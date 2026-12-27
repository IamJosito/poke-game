-- The battles of the hard gyms and of the hard league wait apart from the normal ones, so a user has at most one of
-- each. Those of the other modes have no difficulty of this kind and are all normal.
ALTER TABLE battles ADD COLUMN difficulty VARCHAR(8) NOT NULL DEFAULT 'normal'
    CHECK (difficulty = 'normal' OR (difficulty = 'hard' AND mode IN ('gym', 'league')));
DROP INDEX battles_one_gym_per_user;
CREATE UNIQUE INDEX battles_one_gym_per_user ON battles (user_id, difficulty) WHERE mode = 'gym';
DROP INDEX battles_one_league_per_user;
CREATE UNIQUE INDEX battles_one_league_per_user ON battles (user_id, difficulty) WHERE mode = 'league';
