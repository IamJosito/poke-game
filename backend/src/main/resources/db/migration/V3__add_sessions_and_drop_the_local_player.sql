-- Every capture now belongs to a logged in user. The shared local player had no login,
-- so it is removed together with its captures (ON DELETE CASCADE).
DELETE FROM users WHERE username = 'local-player';

-- Every remaining user registered with an email.
ALTER TABLE users ALTER COLUMN email_hash SET NOT NULL;

-- The unused refresh_tokens table becomes the list of open sessions: one row per login,
-- storing only the SHA-256 hash of the token the browser keeps. Logging out deletes it.
ALTER TABLE refresh_tokens RENAME TO sessions;
ALTER TABLE sessions DROP COLUMN revoked_at;
ALTER TABLE sessions ALTER COLUMN expires_at SET DEFAULT now() + INTERVAL '30 days';
ALTER INDEX refresh_tokens_user_id RENAME TO sessions_user_id;
ALTER INDEX refresh_tokens_pkey RENAME TO sessions_pkey;
ALTER INDEX refresh_tokens_token_hash_key RENAME TO sessions_token_hash_key;
ALTER TABLE sessions RENAME CONSTRAINT refresh_tokens_user_id_fkey TO sessions_user_id_fkey;
