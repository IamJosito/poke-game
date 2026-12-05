-- The email itself is no longer stored, only a keyed hash that identifies it.
-- Dropping the column also drops its unique index.
ALTER TABLE users DROP COLUMN email;

-- Null only for the local player, which has no email.
ALTER TABLE users ADD COLUMN email_hash VARCHAR(64);

CREATE UNIQUE INDEX users_email_hash_unique ON users (email_hash);
