-- Whether a copy was caught shiny, and whether it counts for rankings and achievements: the copies
-- an admin catches with "always shiny" on do not.
ALTER TABLE pokemon_copies ADD COLUMN shiny BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE pokemon_copies ADD COLUMN counts_for_ranking BOOLEAN NOT NULL DEFAULT TRUE;

-- What admins did from the panel, written in the same transaction as the change. The names are the
-- ones at the time, so the history still reads well after an account is renamed or deleted.
CREATE TABLE admin_audit_log (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    admin_id    BIGINT      REFERENCES users (id) ON DELETE SET NULL,
    admin_name  VARCHAR(30) NOT NULL,
    target_id   BIGINT      REFERENCES users (id) ON DELETE SET NULL,
    target_name VARCHAR(30) NOT NULL,
    action      VARCHAR(32) NOT NULL,
    -- What changed, as a JSON object such as {"itemId":"master-ball","quantity":3}
    details     TEXT        NOT NULL DEFAULT '{}',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The history is listed newest first, page after page
CREATE INDEX admin_audit_log_by_date ON admin_audit_log (created_at DESC, id DESC);
