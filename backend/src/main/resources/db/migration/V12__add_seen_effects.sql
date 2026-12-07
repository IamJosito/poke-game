-- The throw effects each user has come across, as 'impact.flash' or 'burst.rain', so the effect
-- guide keeps them from one device to the next. Seen once, kept for good.
CREATE TABLE seen_effects (
    user_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    effect  VARCHAR(40) NOT NULL,
    PRIMARY KEY (user_id, effect)
);
