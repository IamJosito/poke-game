-- The teams saved for the even battles against friends. How many each user can have is up to the API.
CREATE TABLE friend_teams (
    id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX friend_teams_user ON friend_teams (user_id);

-- The Pokémon of each team, in order. They are no copies of anyone: the level is always the same and the
-- stats come from the species, the nature and the points.
CREATE TABLE friend_team_pokemon (
    team_id                BIGINT       NOT NULL REFERENCES friend_teams (id) ON DELETE CASCADE,
    position               INTEGER      NOT NULL CHECK (position BETWEEN 0 AND 2),
    pokemon_id             INTEGER      NOT NULL CHECK (pokemon_id BETWEEN 1 AND 151),
    shiny                  BOOLEAN      NOT NULL,
    nature                 VARCHAR(16)  NOT NULL,
    ability                VARCHAR(32)  NOT NULL,
    hp_points              INTEGER      NOT NULL CHECK (hp_points BETWEEN 0 AND 32),
    attack_points          INTEGER      NOT NULL CHECK (attack_points BETWEEN 0 AND 32),
    defense_points         INTEGER      NOT NULL CHECK (defense_points BETWEEN 0 AND 32),
    special_attack_points  INTEGER      NOT NULL CHECK (special_attack_points BETWEEN 0 AND 32),
    special_defense_points INTEGER      NOT NULL CHECK (special_defense_points BETWEEN 0 AND 32),
    speed_points           INTEGER      NOT NULL CHECK (speed_points BETWEEN 0 AND 32),
    -- From one to four ids separated by commas, as in pokemon_copies
    moves                  VARCHAR(160) NOT NULL,
    PRIMARY KEY (team_id, position),
    UNIQUE (team_id, pokemon_id)
);
