-- The last day, in Spain, each user opened their daily gift. One row a user, so a day cannot be claimed twice.
CREATE TABLE daily_gifts (
    user_id BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    day     DATE   NOT NULL
);
