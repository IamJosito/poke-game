-- The prices an admin changed. Whatever has no row, or a null in it, keeps the price of the code.
-- `buy` is what the shop or the mine charges; `sell` is only kept, as nothing is sold back yet.
CREATE TABLE item_prices (
    kind VARCHAR(16) NOT NULL,
    id   VARCHAR(32) NOT NULL,
    buy  BIGINT,
    sell BIGINT,
    PRIMARY KEY (kind, id)
);

-- A price change in the history is done to no account
ALTER TABLE admin_audit_log ALTER COLUMN target_name DROP NOT NULL;
