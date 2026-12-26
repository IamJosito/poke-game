-- Friend requests waiting for an answer: accepting or rejecting one deletes it.
CREATE TABLE friend_requests (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sender_id   BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    receiver_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL,
    UNIQUE (sender_id, receiver_id),
    CHECK (sender_id <> receiver_id)
);

CREATE INDEX friend_requests_receiver ON friend_requests (receiver_id);

-- Each friendship is two rows, one per side, written and deleted together: the friends of a user are
-- always the rows of their user_id.
CREATE TABLE friendships (
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    friend_id  BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, friend_id),
    CHECK (user_id <> friend_id)
);

CREATE INDEX friendships_friend ON friendships (friend_id);
