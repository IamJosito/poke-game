-- The PokeAPI sprites used as set icons, copied here so the game does not depend on that repository
CREATE TABLE set_icons (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Path inside the PokeAPI/sprites repository
    path         VARCHAR(200) NOT NULL UNIQUE,
    content_type VARCHAR(32)  NOT NULL,
    bytes        BYTEA        NOT NULL
);

-- Batches of resources the admins saved to send again
CREATE TABLE batch_sets (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name      VARCHAR(40)  NOT NULL,
    -- `game:<asset path>` or `sprites:<path in set_icons>`
    icon      VARCHAR(208) NOT NULL,
    -- A JSON array such as [{"itemId":"poke-ball","quantity":10}]
    resources TEXT         NOT NULL
);

-- What every new trainer gets: a single row, which starts as the 10 Poké Balls given until now
CREATE TABLE starting_batch (
    id        BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    resources TEXT NOT NULL
);

INSERT INTO starting_batch (resources) VALUES ('[{"itemId":"poke-ball","quantity":10}]');
