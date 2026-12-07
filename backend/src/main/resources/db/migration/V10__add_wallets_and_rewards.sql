-- The money of each user. Only the server changes it, from what happened in the game: the
-- browser never says how much was earned. A row is created with the first reward.
CREATE TABLE wallets (
    user_id      BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    pokedollars  BIGINT  NOT NULL DEFAULT 0 CHECK (pokedollars >= 0),
    -- A rare currency, earned by catching shiny Pokémon
    shiny_tokens INTEGER NOT NULL DEFAULT 0 CHECK (shiny_tokens >= 0)
);

-- The species whose first capture bonus a user already got. Kept apart from the Pokédex and the
-- Boxes on purpose: releasing every copy of a species must not pay the bonus again.
CREATE TABLE first_capture_bonuses (
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    pokemon_id INTEGER     NOT NULL CHECK (pokemon_id > 0),
    paid_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, pokemon_id)
);

-- Wallets of visitors without an account already added to an account, so each one is added once
CREATE TABLE guest_wallet_claims (
    wallet_id  UUID        PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Arcade captures not paid yet: a game pays them when it ends
ALTER TABLE arcade_scores
    ADD COLUMN unpaid_captures INTEGER NOT NULL DEFAULT 0 CHECK (unpaid_captures >= 0);
