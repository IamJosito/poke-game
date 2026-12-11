-- What an admin did to an account, for its owner to see: GIFT (items, money or a Pokémon given) or
-- RESET. Written in the same transaction as the change; read_at is set once the owner has seen it.
CREATE TABLE user_notices (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind       VARCHAR(16) NOT NULL,
    -- What was given, as a JSON object such as {"itemId":"master-ball","quantity":3}
    details    TEXT        NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at    TIMESTAMPTZ
);

-- Only the unread notices of a user are ever listed
CREATE INDEX user_notices_unread ON user_notices (user_id) WHERE read_at IS NULL;
