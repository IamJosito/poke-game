-- How many times a TESTER may apply each set to their account, and when the count starts again
ALTER TABLE batch_sets
    ADD COLUMN limit_uses  INT        NOT NULL DEFAULT 5,
    ADD COLUMN limit_reset VARCHAR(8) NOT NULL DEFAULT 'DAILY'
        CHECK (limit_reset IN ('DAILY', 'HOURS', 'DAYS', 'WEEKS', 'DATES')),
    -- How long a period lasts, only for HOURS, DAYS and WEEKS
    ADD COLUMN limit_every INT,
    -- The UTC days a set is offered, both included, only for DATES
    ADD COLUMN limit_from  DATE,
    ADD COLUMN limit_to    DATE;

-- The uses each account made of a set in its latest period
CREATE TABLE batch_set_uses (
    set_id       BIGINT      NOT NULL REFERENCES batch_sets (id) ON DELETE CASCADE,
    user_id      BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    used         INT         NOT NULL,
    -- The first use of that period
    window_start TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (set_id, user_id)
);
