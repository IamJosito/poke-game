-- A protected copy cannot be released until the trainer takes the protection off
ALTER TABLE pokemon_copies ADD COLUMN protected BOOLEAN NOT NULL DEFAULT false;
