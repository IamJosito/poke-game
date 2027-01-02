-- The Camp of the shiny token shop: the place, from 1 on, of each Pokémon of the Boxes that trains there. It goes
-- with the copy, so releasing it empties the place.
ALTER TABLE pokemon_copies ADD COLUMN camp_place INTEGER;
CREATE UNIQUE INDEX pokemon_copies_camp_place ON pokemon_copies (user_id, camp_place) WHERE camp_place IS NOT NULL;

-- The losses the Protected streak upgrade has forgiven, on the last day it forgave one
CREATE TABLE streak_shields (
    user_id BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    used_on DATE NOT NULL,
    losses INTEGER NOT NULL
);
