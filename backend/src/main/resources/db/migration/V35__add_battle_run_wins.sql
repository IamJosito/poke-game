-- Arcade battles won in a row in the series this battle belongs to, counting this one once it is won
ALTER TABLE battles ADD COLUMN run_wins INTEGER NOT NULL DEFAULT 0 CHECK (run_wins >= 0);
