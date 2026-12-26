-- The items to hold in battle each user has, but the berries: one of each at most, for good. Giving
-- one to a Pokémon does not take the row away, so it can neither be lost nor copied. The berries pile
-- up, so they stay in inventory_items.
CREATE TABLE held_items (
    user_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    item_id VARCHAR(32) NOT NULL,
    PRIMARY KEY (user_id, item_id)
);

-- What each copy holds. A berry it holds is no longer in inventory_items.
ALTER TABLE pokemon_copies ADD COLUMN held_item VARCHAR(32);

-- There is one of each item, so one copy holds it at most; berries may be held by several
CREATE UNIQUE INDEX pokemon_copies_one_holder
    ON pokemon_copies (user_id, held_item)
    WHERE held_item IS NOT NULL AND held_item NOT LIKE '%-berry';
