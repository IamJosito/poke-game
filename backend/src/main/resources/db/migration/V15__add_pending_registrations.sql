-- An account is created only once its owner types the code sent to their email. Until then the
-- registration waits here, and its username stays reserved while expires_at is in the future.
-- As in users, neither the email, the password nor the code are stored: only their hashes.
-- A null code_hash means the email already has an account: a notice was sent instead of a code,
-- so no code can ever match.
CREATE TABLE pending_registrations (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Hash of the random token that identifies the registration to the browser
    token_hash    VARCHAR(64)  NOT NULL UNIQUE,
    username      VARCHAR(30)  NOT NULL,
    email_hash    VARCHAR(64)  NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    language      VARCHAR(8)   NOT NULL,
    code_hash     VARCHAR(64),
    expires_at    TIMESTAMPTZ  NOT NULL,
    attempts      INTEGER      NOT NULL DEFAULT 0
);

CREATE INDEX pending_registrations_username ON pending_registrations (lower(username));
CREATE INDEX pending_registrations_email_hash ON pending_registrations (email_hash);
CREATE INDEX pending_registrations_expires_at ON pending_registrations (expires_at);

-- Every email sent with a code or a notice, to space them out and cap how many an address gets
-- per hour. Rows older than an hour are no longer needed and are deleted when a new one is added.
CREATE TABLE email_sends (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email_hash VARCHAR(64) NOT NULL,
    purpose    VARCHAR(32) NOT NULL,
    sent_at    TIMESTAMPTZ NOT NULL
);

CREATE INDEX email_sends_email_hash ON email_sends (email_hash, purpose, sent_at);
