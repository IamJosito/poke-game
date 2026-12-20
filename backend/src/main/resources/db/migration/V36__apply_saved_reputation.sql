-- The level no longer waits for medals: the points kept while it did are applied now
DO $$
DECLARE
    waiting RECORD;
    new_level INTEGER;
    new_points BIGINT;
BEGIN
    FOR waiting IN SELECT user_id, level, points, saved FROM reputation WHERE saved > 0 LOOP
        new_level := waiting.level;
        new_points := waiting.points::BIGINT + waiting.saved;
        -- Passing a level takes 100 points plus 10 per level after the first; the last one is 100
        WHILE new_level < 100 AND new_points >= 100 + 10 * (new_level - 1) LOOP
            new_points := new_points - (100 + 10 * (new_level - 1));
            new_level := new_level + 1;
        END LOOP;
        IF new_level >= 100 THEN
            new_points := 0;
        END IF;
        UPDATE reputation SET level = new_level, points = new_points WHERE user_id = waiting.user_id;
    END LOOP;
END $$;

ALTER TABLE reputation DROP COLUMN saved;
