-- Battles against a wild Pokémon that can be caught, apart from those of the arcade
ALTER TABLE battles DROP CONSTRAINT battles_mode_check;
ALTER TABLE battles ADD CONSTRAINT battles_mode_check CHECK (mode IN ('story', 'arcade', 'wild'));
