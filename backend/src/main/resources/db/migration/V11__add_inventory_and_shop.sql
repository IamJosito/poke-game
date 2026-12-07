-- The items of each user and how many of each: Poké Balls for now, berries later. The server
-- changes them, from purchases, gifts and throws; the browser never says how many there are.
CREATE TABLE inventory_items (
    user_id  BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    item_id  VARCHAR(32) NOT NULL,
    quantity INTEGER     NOT NULL CHECK (quantity >= 0),
    PRIMARY KEY (user_id, item_id)
);

-- Card styles and trainer sprites bought, as 'card-style:forest' or 'trainer-sprite:brock'. They
-- are bought once and kept for good, apart from the inventory.
CREATE TABLE owned_cosmetics (
    user_id     BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    cosmetic_id VARCHAR(80) NOT NULL,
    bought_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, cosmetic_id)
);

-- Whether the user already got the starter pack of Poké Balls
ALTER TABLE users ADD COLUMN starter_pack_given BOOLEAN NOT NULL DEFAULT FALSE;

-- Basic balls given to whoever ran out of them, per day: 'user:<id>' or 'guest:<wallet id>'
CREATE TABLE rescue_balls (
    subject VARCHAR(64) NOT NULL,
    day     DATE        NOT NULL,
    given   INTEGER     NOT NULL CHECK (given >= 0),
    PRIMARY KEY (subject, day)
);
