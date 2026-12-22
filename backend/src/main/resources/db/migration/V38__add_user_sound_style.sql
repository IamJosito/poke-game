-- Music and sounds of the app the user wears. Null means they never chose, so the app plays Aventura.
ALTER TABLE users ADD COLUMN sound_style VARCHAR(32);
