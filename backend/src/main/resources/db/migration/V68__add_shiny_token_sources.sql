-- The shiny tokens already given by the sources that give them only once, and by those that give them once a week, so
-- nothing is paid twice. `period` is the Monday of the week in Spain, and empty for what is given only once. An admin
-- reset forgets them.
CREATE TABLE shiny_token_claims (
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    source VARCHAR(32) NOT NULL,
    period VARCHAR(10) NOT NULL,
    claimed_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, source, period)
);

-- How far each user is in the missions of a week
CREATE TABLE weekly_mission_progress (
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    mission VARCHAR(32) NOT NULL,
    week VARCHAR(10) NOT NULL,
    progress INTEGER NOT NULL,
    PRIMARY KEY (user_id, mission, week)
);
