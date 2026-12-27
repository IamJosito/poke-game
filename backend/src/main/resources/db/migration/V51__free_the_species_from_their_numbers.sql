-- Which species there are is up to the API, so turning on more needs no migration.
ALTER TABLE friend_team_pokemon DROP CONSTRAINT friend_team_pokemon_pokemon_id_check;
ALTER TABLE friend_team_pokemon ADD CONSTRAINT friend_team_pokemon_pokemon_id_check CHECK (pokemon_id > 0);

-- Whether the copy is of a legendary or mythical species: the API tells it with each new copy. Until now
-- the index below had their numbers, and there were only these five.
ALTER TABLE pokemon_copies ADD COLUMN legendary BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE pokemon_copies SET legendary = TRUE WHERE pokemon_id IN (144, 145, 146, 150, 151);

-- They stay unique per user, but for those of a reward or sent by a friend
DROP INDEX pokemon_copies_unique_legendary;
CREATE UNIQUE INDEX pokemon_copies_unique_legendary
    ON pokemon_copies (user_id, pokemon_id)
    WHERE legendary AND NOT from_reward AND NOT from_friend;
