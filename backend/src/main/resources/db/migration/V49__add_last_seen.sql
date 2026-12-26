-- When the player was last connected: null until they go offline for the first time with this version.
-- Whether their friends are told is up to them, and everyone starts telling it.
ALTER TABLE users
    ADD COLUMN last_seen_at TIMESTAMPTZ,
    ADD COLUMN show_last_seen BOOLEAN NOT NULL DEFAULT TRUE;
