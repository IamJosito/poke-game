-- What the upgrades of the shiny shop for the wild Pokémon remember
CREATE TABLE wild_lures (
    user_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    zone    VARCHAR(20) NOT NULL,
    type    VARCHAR(16) NOT NULL,
    PRIMARY KEY (user_id, zone)
);

CREATE TABLE whistle_uses (
    user_id BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    used_on DATE   NOT NULL,
    uses    INT    NOT NULL CHECK (uses > 0)
);

CREATE TABLE shiny_chains (
    user_id    BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    pokemon_id INT    NOT NULL,
    length     INT    NOT NULL CHECK (length > 0)
);
