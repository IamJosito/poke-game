-- What each Pokémon of a team for the even battles holds: any item, whether the user has it or not. The
-- teams saved before hold nothing. Which items are allowed, and that a team repeats none, is up to the API.
ALTER TABLE friend_team_pokemon ADD COLUMN held_item VARCHAR(32);
