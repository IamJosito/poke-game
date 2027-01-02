-- Exp. Share, Lucky Egg and Amulet Coin stop being held: they count for the whole team while they are enabled.
-- Only the global ones are switched off by their owner; the others are always enabled.
ALTER TABLE held_items ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- Who had one on a Pokémon keeps it in the account, enabled
INSERT INTO held_items (user_id, item_id)
SELECT DISTINCT user_id, held_item FROM pokemon_copies WHERE held_item IN ('lucky-egg', 'amulet-coin')
ON CONFLICT DO NOTHING;

UPDATE pokemon_copies SET held_item = NULL WHERE held_item IN ('lucky-egg', 'amulet-coin');
UPDATE friend_team_pokemon SET held_item = NULL WHERE held_item IN ('lucky-egg', 'amulet-coin');

-- A saved batch cannot give a Pokémon that holds one: it gives the item on its own instead
CREATE FUNCTION pg_temp.without_global_items(resources TEXT) RETURNS TEXT AS $$
    WITH lines AS (
        SELECT line, position FROM jsonb_array_elements(resources::jsonb) WITH ORDINALITY AS t (line, position)
    ),
    taken AS (
        SELECT line ->> 'heldItem' AS item, MIN(position) AS position
        FROM lines
        WHERE line ->> 'heldItem' IN ('lucky-egg', 'amulet-coin')
        GROUP BY 1
    ),
    changed AS (
        SELECT CASE WHEN line ->> 'heldItem' IN ('lucky-egg', 'amulet-coin') THEN line - 'heldItem' ELSE line END AS line,
               position
        FROM lines
        UNION ALL
        SELECT jsonb_build_object('itemId', item, 'quantity', 1), 1000000 + position
        FROM taken
        WHERE NOT EXISTS (SELECT 1 FROM lines WHERE line ->> 'itemId' = taken.item)
    ),
    -- Two lines that only differed by what was held are one now
    merged AS (
        SELECT (line - 'quantity') ||
                   jsonb_build_object('quantity', SUM((line ->> 'quantity')::bigint)) AS line,
               MIN(position) AS position
        FROM changed
        GROUP BY line - 'quantity'
    )
    SELECT COALESCE(jsonb_agg(line ORDER BY position), '[]'::jsonb)::text FROM merged
$$ LANGUAGE SQL;

UPDATE batch_sets SET resources = pg_temp.without_global_items(resources)
WHERE resources LIKE '%"lucky-egg"%' OR resources LIKE '%"amulet-coin"%';

UPDATE starting_batch SET resources = pg_temp.without_global_items(resources)
WHERE resources LIKE '%"lucky-egg"%' OR resources LIKE '%"amulet-coin"%';
