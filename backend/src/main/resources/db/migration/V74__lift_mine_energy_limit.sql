-- The maximum energy comes from the catalog, and the miner's lantern raises it above 100
ALTER TABLE mines
    DROP CONSTRAINT mines_energy_check,
    ADD CONSTRAINT mines_energy_check CHECK (energy >= 0);
