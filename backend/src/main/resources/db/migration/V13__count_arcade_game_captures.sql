-- Arcade captures are paid as they happen: the column counts the captures of the game being played,
-- so it knows when the game reached the most it pays
ALTER TABLE arcade_scores RENAME COLUMN unpaid_captures TO game_captures;
