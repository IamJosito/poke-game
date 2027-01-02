-- The teams the users with the saved teams upgrade keep to change with one tap, one per slot. Their members are kept
-- as they were when saved, in JSON: one that is released or sent is still known by name afterwards.
CREATE TABLE saved_teams (
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    slot INT NOT NULL CHECK (slot >= 0),
    name VARCHAR(20) NOT NULL,
    members TEXT NOT NULL,
    PRIMARY KEY (user_id, slot)
);
