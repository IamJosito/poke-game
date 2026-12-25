-- The groups each user puts their friends in, only for them. How many each user can have is up to the
-- API. They go in the order they were made; «General», where everyone else is, is not one of them.
CREATE TABLE friend_groups (
    id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name    VARCHAR(20) NOT NULL
);

CREATE INDEX friend_groups_user ON friend_groups (user_id);

-- Where user_id has friend_id: a group of user_id, or none for «General».
ALTER TABLE friendships
    ADD COLUMN group_id BIGINT REFERENCES friend_groups (id) ON DELETE SET NULL;

CREATE INDEX friendships_group ON friendships (group_id);
