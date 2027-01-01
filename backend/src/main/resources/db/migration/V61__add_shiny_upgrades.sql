-- The upgrades of the shiny token shop each user has bought. They are bought once and kept for good, until an admin
-- resets the account. Which ones exist, and what they cost, is in `resources/shiny-shop/upgrades.json`.
CREATE TABLE shiny_upgrades (
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    upgrade_id VARCHAR(32) NOT NULL,
    bought_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, upgrade_id)
);
