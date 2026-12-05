-- How the trainer looks. Null means the user never chose, so the app shows its default.
ALTER TABLE users ADD COLUMN trainer_sprite VARCHAR(64);
ALTER TABLE users ADD COLUMN card_style VARCHAR(32);
