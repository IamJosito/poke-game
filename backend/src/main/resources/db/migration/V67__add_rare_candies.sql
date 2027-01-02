-- The Rare Candy is a new item of the inventory. Who already claimed a level of reputation that gives it, or won a
-- medal, gets its candies now, once: 1 for a level ending in 5, 3 for one ending in 0 and 2 for each medal, of the
-- normal league and of the hard one. The levels reached and not claimed yet give theirs when they are claimed.
INSERT INTO inventory_items (user_id, item_id, quantity)
SELECT user_id, 'rare-candy', LEAST(SUM(candies), 999)
FROM (
    SELECT user_id, CASE WHEN level % 10 = 0 THEN 3 ELSE 1 END AS candies
    FROM reputation_reward_claims
    WHERE level % 5 = 0
    UNION ALL
    -- A medal is had by beating any of its leaders
    SELECT user_id, 2 AS candies
    FROM (
        SELECT DISTINCT wins.user_id, wins.difficulty, leaders.medal
        FROM gym_wins wins
        JOIN (VALUES
    ('falkner', 1),
    ('cheren', 1),
    ('brock', 1),
    ('roark', 1),
    ('roxanne', 1),
    ('bugsy', 2),
    ('roxie', 2),
    ('brawly', 2),
    ('misty', 2),
    ('gardenia', 2),
    ('whitney', 3),
    ('lt-surge', 3),
    ('wattson', 3),
    ('burgh', 3),
    ('maylene', 3),
    ('morty', 4),
    ('flannery', 4),
    ('erika', 4),
    ('crasher-wake', 4),
    ('elesa', 4),
    ('norman', 5),
    ('chuck', 5),
    ('clay', 5),
    ('fantina', 5),
    ('koga', 5),
    ('winona', 6),
    ('jasmine', 6),
    ('byron', 6),
    ('skyla', 6),
    ('sabrina', 6),
    ('pryce', 7),
    ('candice', 7),
    ('blaine', 7),
    ('tate-liza', 7),
    ('drayden', 7),
    ('clair', 8),
    ('wallace', 8),
    ('giovanni', 8),
    ('volkner', 8),
    ('marlon', 8)
        ) AS leaders (id, medal) ON leaders.id = wins.leader
    ) medals
) earned
GROUP BY user_id;
