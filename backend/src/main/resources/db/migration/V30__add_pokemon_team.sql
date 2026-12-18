-- A copy is either in a slot of a Box or one of the up to six of the team, whose slots go from 0 to 5.
ALTER TABLE pokemon_copies
    ADD COLUMN team_slot INTEGER CHECK (team_slot BETWEEN 0 AND 5),
    ALTER COLUMN box_number DROP NOT NULL,
    ALTER COLUMN box_slot DROP NOT NULL;

ALTER TABLE pokemon_copies
    ADD CONSTRAINT pokemon_copies_place CHECK (
        (team_slot IS NULL AND box_number IS NOT NULL AND box_slot IS NOT NULL)
        OR (team_slot IS NOT NULL AND box_number IS NULL AND box_slot IS NULL)
    ),
    -- Deferred so the team can be reordered row by row within a transaction
    ADD CONSTRAINT pokemon_copies_team_slot UNIQUE (user_id, team_slot) DEFERRABLE INITIALLY DEFERRED;
