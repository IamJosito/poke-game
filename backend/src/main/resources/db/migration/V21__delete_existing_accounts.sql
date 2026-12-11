-- Accounts now start only once their email is verified, so the ones created before that are
-- deleted: everyone signs up again. Only data goes, the schema stays as it is.
--
-- Wallets, inventories, Pokémon copies, cosmetics, notices, sessions and the rest of each user's
-- rows go with the user (ON DELETE CASCADE). What follows is what does not:
-- the admin history only loses its links to users, and the tables below hold no user id at all.
DELETE FROM admin_audit_log;
DELETE FROM pending_registrations;
DELETE FROM account_codes;
DELETE FROM email_sends;
-- Balls given to visitors without an account ('guest:<wallet id>') stay: they are not accounts
DELETE FROM rescue_balls WHERE subject LIKE 'user:%';

DELETE FROM users;
