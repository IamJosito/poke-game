-- The battle zones each user has already seen open, so a new one is told only once and from any
-- browser. A user without any has never entered: the first zone is always open.
CREATE TABLE seen_zones (
    user_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    zone    VARCHAR(20) NOT NULL,
    PRIMARY KEY (user_id, zone)
);
