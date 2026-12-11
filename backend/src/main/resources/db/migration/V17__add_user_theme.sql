-- Colour theme of the app the user wears. Null means they never chose, so the app shows Kanto.
ALTER TABLE users ADD COLUMN theme VARCHAR(32);
