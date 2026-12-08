-- Codes that prove someone owns an address before their account changes: recovering the password
-- and changing the email. Each row is one operation going through its steps, named by a random
-- token kept by the browser, of which only the hash is stored. As elsewhere, neither the email
-- nor the code are stored: only their hashes.
--
-- operation 'reset_password':  step 'code' -> 'verified' (then the new password is saved)
-- operation 'change_email':    step 'current_code' -> 'new_email' -> 'new_code' (then saved)
--
-- A null user_id means nobody has the email asked for: nothing was sent and no code_hash is kept,
-- so no code can ever match, while the browser gets the same answer as for a real account.
-- A null code_hash also marks the steps that wait for no code, and a new email already in use.
CREATE TABLE account_codes (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,
    user_id     BIGINT REFERENCES users (id) ON DELETE CASCADE,
    operation   VARCHAR(32) NOT NULL,
    step        VARCHAR(32) NOT NULL,
    -- Hash of the address the last code went to
    email_hash  VARCHAR(64) NOT NULL,
    language    VARCHAR(8)  NOT NULL,
    code_hash   VARCHAR(64),
    expires_at  TIMESTAMPTZ NOT NULL,
    attempts    INTEGER     NOT NULL DEFAULT 0
);

CREATE INDEX account_codes_user_id ON account_codes (user_id);
CREATE INDEX account_codes_email_hash ON account_codes (email_hash);
CREATE INDEX account_codes_expires_at ON account_codes (expires_at);
