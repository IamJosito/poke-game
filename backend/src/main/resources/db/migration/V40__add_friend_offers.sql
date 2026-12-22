-- What a user sends to a friend and waits for an answer: a gift, or a trade when it asks for a
-- species. The copy stays in the Box of its owner, reserved while the row is here: answering or
-- cancelling deletes it. A copy goes in one offer at most.
CREATE TABLE friend_offers (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sender_id         BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    receiver_id       BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    copy_id           BIGINT      NOT NULL UNIQUE REFERENCES pokemon_copies (id) ON DELETE CASCADE,
    -- Null in a gift
    wanted_pokemon_id INTEGER CHECK (wanted_pokemon_id > 0),
    created_at        TIMESTAMPTZ NOT NULL,
    CHECK (sender_id <> receiver_id)
);

CREATE INDEX friend_offers_sender ON friend_offers (sender_id);
CREATE INDEX friend_offers_receiver ON friend_offers (receiver_id);

-- A legendary that a friend sends may repeat one the user has, as those of the rewards do
ALTER TABLE pokemon_copies ADD COLUMN from_friend BOOLEAN NOT NULL DEFAULT FALSE;

DROP INDEX pokemon_copies_unique_legendary;
CREATE UNIQUE INDEX pokemon_copies_unique_legendary
    ON pokemon_copies (user_id, pokemon_id)
    WHERE pokemon_id IN (144, 145, 146, 150, 151) AND NOT from_reward AND NOT from_friend;
