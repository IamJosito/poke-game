-- Who may use the admin panel. Every account starts as USER; ADMIN is only given from the
-- database, and TESTER from the panel.
ALTER TABLE users ADD COLUMN role VARCHAR(8) NOT NULL DEFAULT 'USER'
    CONSTRAINT users_role_check CHECK (role IN ('USER', 'TESTER', 'ADMIN'));

-- An admin catches every Pokémon shiny while this is on.
ALTER TABLE users ADD COLUMN always_shiny BOOLEAN NOT NULL DEFAULT FALSE;

-- Until when this session may use the admin panel without typing the password again.
ALTER TABLE sessions ADD COLUMN admin_confirmed_until TIMESTAMPTZ;
