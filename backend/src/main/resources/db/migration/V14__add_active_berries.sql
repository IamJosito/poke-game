-- The berry each user has working and until when; one at a time, so a new one replaces the row.
-- A row whose time is up is the same as none: it is only read while ends_at is in the future.
CREATE TABLE active_berries (
    user_id  BIGINT      PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    berry_id VARCHAR(32) NOT NULL,
    ends_at  TIMESTAMPTZ NOT NULL
);
