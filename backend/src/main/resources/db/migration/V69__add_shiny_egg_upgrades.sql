-- The second hatchling of an egg of twins, decided with the first one when the couple leaves the egg.
ALTER TABLE daycare_eggs ADD COLUMN twin TEXT;

-- The mystery egg of each user: the week, named by its Monday, of the last ones they took and how many,
-- and the egg they hold, if they have not opened it yet.
CREATE TABLE mystery_eggs (
    user_id BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    week VARCHAR(10) NOT NULL,
    taken INTEGER NOT NULL CHECK (taken > 0),
    species_id INTEGER,
    wins INTEGER NOT NULL DEFAULT 0
);
