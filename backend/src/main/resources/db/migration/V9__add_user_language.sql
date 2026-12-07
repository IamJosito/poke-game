-- Language the user chose for the app. Null means they never chose, so the app shows English.
ALTER TABLE users ADD COLUMN language VARCHAR(8);
