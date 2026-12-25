-- The story battles won at very hard by each user, which are never taken away, and the rare items to
-- choose they give, one each ten of them. `chosen` counts the settled ones, so some are pending while
-- it is less than a tenth of the wins. The options of the next one, separated by commas, are kept so
-- asking again does not change them; null until they are asked for.
CREATE TABLE battle_rares (
    user_id BIGINT  PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    wins    INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
    chosen  INTEGER NOT NULL DEFAULT 0 CHECK (chosen >= 0),
    options TEXT
);
