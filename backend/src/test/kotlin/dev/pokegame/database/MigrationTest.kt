package dev.pokegame.database

import dev.pokegame.gyms.Gyms
import dev.pokegame.support.startMigratedPostgres
import dev.pokegame.support.startPostgres
import org.flywaydb.core.Flyway
import java.sql.SQLException
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class MigrationTest {
    @Test
    fun `migrations create the expected schema`() {
        startPostgres().use { postgres ->
            migrate(postgres.postgresDatabase)

            assertEquals("""
                account_codes.id bigint not null
                account_codes.token_hash character varying not null
                account_codes.user_id bigint null
                account_codes.operation character varying not null
                account_codes.step character varying not null
                account_codes.email_hash character varying not null
                account_codes.language character varying not null
                account_codes.code_hash character varying null
                account_codes.expires_at timestamp with time zone not null
                account_codes.attempts integer not null
                active_berries.user_id bigint not null
                active_berries.berry_id character varying not null
                active_berries.ends_at timestamp with time zone not null
                admin_audit_log.id bigint not null
                admin_audit_log.admin_id bigint null
                admin_audit_log.admin_name character varying not null
                admin_audit_log.target_id bigint null
                admin_audit_log.target_name character varying null
                admin_audit_log.action character varying not null
                admin_audit_log.details text not null
                admin_audit_log.created_at timestamp with time zone not null
                arcade_game_scores.user_id bigint not null
                arcade_game_scores.game character varying not null
                arcade_game_scores.best_streak integer not null
                arcade_scores.user_id bigint not null
                arcade_scores.captures integer not null
                arcade_scores.streak integer not null
                arcade_scores.best_streak integer not null
                arcade_scores.game_captures integer not null
                arcade_scores.game character varying null
                arcade_scores.game_new_record boolean not null
                ball_throws.user_id bigint not null
                ball_throws.ball_type character varying not null
                ball_throws.effect_id character varying not null
                batch_set_uses.set_id bigint not null
                batch_set_uses.user_id bigint not null
                batch_set_uses.used integer not null
                batch_set_uses.window_start timestamp with time zone not null
                batch_sets.id bigint not null
                batch_sets.name character varying not null
                batch_sets.icon character varying not null
                batch_sets.resources text not null
                batch_sets.limit_uses integer not null
                batch_sets.limit_reset character varying not null
                batch_sets.limit_every integer null
                batch_sets.limit_from date null
                batch_sets.limit_to date null
                battle_rares.user_id bigint not null
                battle_rares.wins integer not null
                battle_rares.chosen integer not null
                battle_rares.options text null
                battles.id bigint not null
                battles.user_id bigint not null
                battles.mode character varying not null
                battles.version integer not null
                battles.copy_ids character varying not null
                battles.state text not null
                battles.run_wins integer not null
                battles.difficulty character varying not null
                daily_gifts.user_id bigint not null
                daily_gifts.day date not null
                daycare_eggs.pair_id bigint not null
                daycare_eggs.hatchling text not null
                daycare_eggs.wins integer not null
                daycare_eggs.battles_needed integer not null
                daycare_eggs.twin text null
                daycare_pairs.id bigint not null
                daycare_pairs.user_id bigint not null
                daycare_pairs.slot integer not null
                daycare_pairs.first_copy_id bigint not null
                daycare_pairs.second_copy_id bigint not null
                daycare_pairs.wins integer not null
                email_sends.id bigint not null
                email_sends.email_hash character varying not null
                email_sends.purpose character varying not null
                email_sends.sent_at timestamp with time zone not null
                encounters.id uuid not null
                encounters.user_id bigint null
                encounters.guest_id uuid null
                encounters.pokemon text not null
                encounters.ranked boolean not null
                encounters.created_at timestamp with time zone not null
                encounters.used_at timestamp with time zone null
                encounters.held_item character varying null
                farm_trees.user_id bigint not null
                farm_trees.slot integer not null
                farm_trees.ready_at timestamp with time zone not null
                farm_workers.copy_id bigint not null
                farm_workers.user_id bigint not null
                farm_workers.id bigint not null
                first_capture_bonuses.user_id bigint not null
                first_capture_bonuses.pokemon_id integer not null
                first_capture_bonuses.paid_at timestamp with time zone not null
                friend_battle_copies.room character varying not null
                friend_battle_copies.copy_id bigint not null
                friend_battle_copies.user_id bigint not null
                friend_battle_copies.held_until timestamp with time zone not null
                friend_battles.id bigint not null
                friend_battles.room character varying not null
                friend_battles.mode character varying not null
                friend_battles.winner_id bigint not null
                friend_battles.loser_id bigint not null
                friend_battles.forfeit boolean not null
                friend_battles.ended_at timestamp with time zone not null
                friend_groups.id bigint not null
                friend_groups.user_id bigint not null
                friend_groups.name character varying not null
                friend_offers.id bigint not null
                friend_offers.sender_id bigint not null
                friend_offers.receiver_id bigint not null
                friend_offers.copy_id bigint not null
                friend_offers.wanted_pokemon_id integer null
                friend_offers.created_at timestamp with time zone not null
                friend_requests.id bigint not null
                friend_requests.sender_id bigint not null
                friend_requests.receiver_id bigint not null
                friend_requests.created_at timestamp with time zone not null
                friend_team_pokemon.team_id bigint not null
                friend_team_pokemon.position integer not null
                friend_team_pokemon.pokemon_id integer not null
                friend_team_pokemon.shiny boolean not null
                friend_team_pokemon.nature character varying not null
                friend_team_pokemon.ability character varying not null
                friend_team_pokemon.hp_points integer not null
                friend_team_pokemon.attack_points integer not null
                friend_team_pokemon.defense_points integer not null
                friend_team_pokemon.special_attack_points integer not null
                friend_team_pokemon.special_defense_points integer not null
                friend_team_pokemon.speed_points integer not null
                friend_team_pokemon.moves character varying not null
                friend_team_pokemon.held_item character varying null
                friend_teams.id bigint not null
                friend_teams.user_id bigint not null
                friendships.user_id bigint not null
                friendships.friend_id bigint not null
                friendships.created_at timestamp with time zone not null
                friendships.group_id bigint null
                gentle_hits.user_id bigint not null
                gentle_hits.active boolean not null
                guest_wallet_claims.wallet_id uuid not null
                guest_wallet_claims.user_id bigint not null
                guest_wallet_claims.claimed_at timestamp with time zone not null
                guest_wallet_claims.starter_copies boolean not null
                gym_wins.user_id bigint not null
                gym_wins.difficulty character varying not null
                gym_wins.leader character varying not null
                gym_wins.won_at timestamp with time zone not null
                hall_of_fame.id bigint not null
                hall_of_fame.user_id bigint not null
                hall_of_fame.difficulty character varying not null
                hall_of_fame.rivals character varying not null
                hall_of_fame.team text not null
                hall_of_fame.entered_at timestamp with time zone not null
                held_items.user_id bigint not null
                held_items.item_id character varying not null
                held_items.enabled boolean not null
                imported_copies.uid character varying not null
                inventory_items.user_id bigint not null
                inventory_items.item_id character varying not null
                inventory_items.quantity integer not null
                item_prices.kind character varying not null
                item_prices.id character varying not null
                item_prices.buy bigint null
                item_prices.sell bigint null
                league_runs.user_id bigint not null
                league_runs.difficulty character varying not null
                league_runs.rivals character varying not null
                league_runs.copy_ids character varying not null
                league_runs.wins integer not null
                league_runs.started_at timestamp with time zone not null
                league_wins.user_id bigint not null
                league_wins.difficulty character varying not null
                league_wins.number integer not null
                league_wins.won_at timestamp with time zone not null
                mine_discoveries.user_id bigint not null
                mine_discoveries.item_id character varying not null
                mine_expeditions.user_id bigint not null
                mine_expeditions.board text not null
                mines.user_id bigint not null
                mines.energy integer not null
                mines.energy_at timestamp with time zone not null
                mines.pickaxe_level integer not null
                mines.equipped integer not null
                mystery_eggs.user_id bigint not null
                mystery_eggs.week character varying not null
                mystery_eggs.taken integer not null
                mystery_eggs.species_id integer null
                mystery_eggs.wins integer not null
                owned_cosmetics.user_id bigint not null
                owned_cosmetics.cosmetic_id character varying not null
                owned_cosmetics.bought_at timestamp with time zone not null
                pending_registrations.id bigint not null
                pending_registrations.token_hash character varying not null
                pending_registrations.username character varying not null
                pending_registrations.email_hash character varying not null
                pending_registrations.password_hash character varying not null
                pending_registrations.language character varying not null
                pending_registrations.code_hash character varying null
                pending_registrations.expires_at timestamp with time zone not null
                pending_registrations.attempts integer not null
                pokemon_copies.id bigint not null
                pokemon_copies.user_id bigint not null
                pokemon_copies.pokemon_id integer not null
                pokemon_copies.captured_at timestamp with time zone not null
                pokemon_copies.box_number integer null
                pokemon_copies.box_slot integer null
                pokemon_copies.protected boolean not null
                pokemon_copies.shiny boolean not null
                pokemon_copies.counts_for_ranking boolean not null
                pokemon_copies.level integer not null
                pokemon_copies.experience integer not null
                pokemon_copies.nickname character varying null
                pokemon_copies.nature character varying not null
                pokemon_copies.ability character varying not null
                pokemon_copies.gender character varying null
                pokemon_copies.hp_points integer not null
                pokemon_copies.attack_points integer not null
                pokemon_copies.defense_points integer not null
                pokemon_copies.special_attack_points integer not null
                pokemon_copies.special_defense_points integer not null
                pokemon_copies.speed_points integer not null
                pokemon_copies.moves character varying not null
                pokemon_copies.original_trainer character varying null
                pokemon_copies.from_admin boolean not null
                pokemon_copies.team_slot integer null
                pokemon_copies.from_reward boolean not null
                pokemon_copies.from_friend boolean not null
                pokemon_copies.held_item character varying null
                pokemon_copies.legendary boolean not null
                pokemon_copies.from_daycare boolean not null
                pokemon_copies.camp_place integer null
                reputation.user_id bigint not null
                reputation.level integer not null
                reputation.points integer not null
                reputation.story_streak integer not null
                reputation.battle_streak integer not null
                reputation_rare_choices.user_id bigint not null
                reputation_rare_choices.level integer not null
                reputation_rare_choices.options text not null
                reputation_rare_choices.chosen_item character varying null
                reputation_rare_choices.settled_at timestamp with time zone null
                reputation_reward_claims.user_id bigint not null
                reputation_reward_claims.level integer not null
                reputation_reward_claims.claimed_at timestamp with time zone not null
                rescue_balls.subject character varying not null
                rescue_balls.day date not null
                rescue_balls.given integer not null
                saved_teams.user_id bigint not null
                saved_teams.slot integer not null
                saved_teams.name character varying not null
                saved_teams.members text not null
                seen_effects.user_id bigint not null
                seen_effects.effect character varying not null
                seen_zones.user_id bigint not null
                seen_zones.zone character varying not null
                sessions.id bigint not null
                sessions.user_id bigint not null
                sessions.token_hash character varying not null
                sessions.created_at timestamp with time zone not null
                sessions.expires_at timestamp with time zone not null
                sessions.admin_confirmed_until timestamp with time zone null
                set_icons.id bigint not null
                set_icons.path character varying not null
                set_icons.content_type character varying not null
                set_icons.bytes bytea not null
                shiny_chains.user_id bigint not null
                shiny_chains.pokemon_id integer not null
                shiny_chains.length integer not null
                shiny_token_claims.user_id bigint not null
                shiny_token_claims.source character varying not null
                shiny_token_claims.period character varying not null
                shiny_token_claims.claimed_at timestamp with time zone not null
                shiny_upgrades.user_id bigint not null
                shiny_upgrades.upgrade_id character varying not null
                shiny_upgrades.bought_at timestamp with time zone not null
                starter_choices.user_id bigint not null
                starter_choices.pokemon_id integer not null
                starter_choices.chosen_at timestamp with time zone not null
                starting_batch.id boolean not null
                starting_batch.resources text not null
                streak_shields.user_id bigint not null
                streak_shields.used_on date not null
                streak_shields.losses integer not null
                tournament_runs.user_id bigint not null
                tournament_runs.state text not null
                tournament_runs.started_at timestamp with time zone not null
                tournament_wins.user_id bigint not null
                tournament_wins.times integer not null
                unlocked_recipes.user_id bigint not null
                unlocked_recipes.ball_id character varying not null
                user_notices.id bigint not null
                user_notices.user_id bigint not null
                user_notices.kind character varying not null
                user_notices.details text not null
                user_notices.created_at timestamp with time zone not null
                user_notices.read_at timestamp with time zone null
                users.id bigint not null
                users.username character varying not null
                users.password_hash character varying not null
                users.created_at timestamp with time zone not null
                users.email_hash character varying not null
                users.trainer_sprite character varying null
                users.card_style character varying null
                users.language character varying null
                users.starter_pack_given boolean not null
                users.theme character varying null
                users.role character varying not null
                users.always_shiny boolean not null
                users.sound_style character varying null
                users.last_seen_at timestamp with time zone null
                users.show_last_seen boolean not null
                wallets.user_id bigint not null
                wallets.pokedollars bigint not null
                wallets.shiny_tokens integer not null
                weekly_challenges.user_id bigint not null
                weekly_challenges.week character varying not null
                weekly_challenges.leader character varying not null
                weekly_challenges.team text not null
                weekly_mission_progress.user_id bigint not null
                weekly_mission_progress.mission character varying not null
                weekly_mission_progress.week character varying not null
                weekly_mission_progress.progress integer not null
                whistle_uses.user_id bigint not null
                whistle_uses.used_on date not null
                whistle_uses.uses integer not null
                wild_lures.user_id bigint not null
                wild_lures.zone character varying not null
                wild_lures.type character varying not null
            """.trimIndent(), postgres.postgresDatabase.describeSchema())
        }
    }

    @Test
    fun `a recipe is unlocked once per user and goes with their account`() {
        startMigratedPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            database.insertUser("Ash", "hash")
            val unlock = "INSERT INTO unlocked_recipes (user_id, ball_id) SELECT id, 'great-ball' FROM users"
            database.execute(unlock)

            assertFailsWith<java.sql.SQLException> { database.execute(unlock) }

            database.execute("DELETE FROM users")
            assertEquals(listOf("0"), database.queryRows("SELECT count(*) FROM unlocked_recipes"))
        }
    }

    @Test
    fun `usernames are unique regardless of case`() {
        startPostgres().use { postgres ->
            migrate(postgres.postgresDatabase)
            postgres.postgresDatabase.insertUser("Ash", "first-hash")

            assertFailsWith<java.sql.SQLException> {
                postgres.postgresDatabase.insertUser("ash", "second-hash")
            }
        }
    }

    @Test
    fun `an email belongs to a single user`() {
        startPostgres().use { postgres ->
            migrate(postgres.postgresDatabase)
            postgres.postgresDatabase.insertUser("Ash", "same-hash")

            assertFailsWith<java.sql.SQLException> {
                postgres.postgresDatabase.insertUser("Misty", "same-hash")
            }
        }
    }

    @Test
    fun `the shared local player and its captures are removed`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("2").load().migrate()
            database.execute(
                "INSERT INTO users (username, password_hash) VALUES ('local-player', '!')",
                "INSERT INTO users (username, email_hash, password_hash) VALUES ('ash', 'hash', 'hash')",
                "INSERT INTO captured_pokemons (user_id, pokemon_id) SELECT id, 25 FROM users",
            )

            migrateBeforeAccountsWereDeleted(database)

            assertEquals(
                listOf("ash 25"),
                database.queryRows(
                    "SELECT username || ' ' || pokemon_id FROM users JOIN pokemon_copies ON users.id = user_id",
                ),
            )
        }
    }

    @Test
    fun `users from before the themes wear none, which is kanto`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("16").load().migrate()
            database.insertUser("Ash", "hash")

            migrateBeforeAccountsWereDeleted(database)

            assertEquals(listOf("Ash null"), database.queryRows("SELECT username || ' ' || COALESCE(theme, 'null') FROM users"))
        }
    }

    @Test
    fun `sessions expire after 30 days`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            migrate(database)
            database.insertUser("Ash", "hash")
            database.execute("INSERT INTO sessions (user_id, token_hash) SELECT id, 'token-hash' FROM users")

            assertEquals(
                listOf("30 days"),
                database.queryRows("SELECT (expires_at - created_at)::text FROM sessions"),
            )
        }
    }

    @Test
    fun `accounts from before the email verification are deleted with all their data`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("20").load().migrate()
            database.insertUser("Ash", "ash-hash")
            database.insertUser("Misty", "misty-hash")
            val ash = "(SELECT id FROM users WHERE username = 'Ash')"
            val misty = "(SELECT id FROM users WHERE username = 'Misty')"
            database.execute(
                "INSERT INTO sessions (user_id, token_hash) SELECT id, 'token-' || id FROM users",
                "INSERT INTO wallets (user_id, pokedollars) SELECT id, 500 FROM users",
                "INSERT INTO first_capture_bonuses (user_id, pokemon_id) SELECT id, 25 FROM users",
                "INSERT INTO guest_wallet_claims (wallet_id, user_id) VALUES (gen_random_uuid(), $ash)",
                "INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, 'poke-ball', 3 FROM users",
                "INSERT INTO owned_cosmetics (user_id, cosmetic_id) SELECT id, 'card-style' FROM users",
                "INSERT INTO seen_effects (user_id, effect) SELECT id, 'confetti' FROM users",
                "INSERT INTO active_berries (user_id, berry_id, ends_at) SELECT id, 'razz', now() FROM users",
                "INSERT INTO arcade_scores (user_id) SELECT id FROM users",
                "INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot) SELECT id, 25, 1, 0 FROM users",
                "INSERT INTO user_notices (user_id, kind) SELECT id, 'gift' FROM users",
                "INSERT INTO admin_audit_log (admin_id, admin_name, target_id, target_name, action) " +
                    "VALUES ($ash, 'Ash', $misty, 'Misty', 'gift')",
                "INSERT INTO account_codes (token_hash, user_id, operation, step, email_hash, language, expires_at) " +
                    "VALUES ('code-1', $ash, 'reset_password', 'code', 'ash-hash', 'en', now()), " +
                    "('code-2', NULL, 'reset_password', 'code', 'nobody-hash', 'en', now())",
                "INSERT INTO pending_registrations (token_hash, username, email_hash, password_hash, language, expires_at) " +
                    "VALUES ('registration', 'Brock', 'brock-hash', 'hash', 'es', now())",
                "INSERT INTO email_sends (email_hash, purpose, sent_at) VALUES ('brock-hash', 'register', now())",
                "INSERT INTO rescue_balls (subject, day, given) " +
                    "SELECT 'user:' || id, current_date, 1 FROM users " +
                    "UNION ALL SELECT 'guest:00000000-0000-0000-0000-000000000001', current_date, 1",
            )

            migrate(database)

            val userTables = listOf(
                "users", "sessions", "wallets", "first_capture_bonuses", "guest_wallet_claims",
                "inventory_items", "owned_cosmetics", "seen_effects", "active_berries", "arcade_scores",
                "pokemon_copies", "user_notices", "admin_audit_log", "account_codes",
                "pending_registrations", "email_sends",
            )
            userTables.forEach { table ->
                assertEquals(listOf("0"), database.queryRows("SELECT count(*) FROM $table"), table)
            }
            assertEquals(
                listOf("guest:00000000-0000-0000-0000-000000000001"),
                database.queryRows("SELECT subject FROM rescue_balls"),
            )
        }
    }

    @Test
    fun `the points saved while waiting for a medal are applied`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("35").load().migrate()
            listOf("Ash", "Misty", "Brock").forEach { database.insertUser(it, "$it-hash") }
            val insert = "INSERT INTO reputation (user_id, level, points, saved) SELECT id,"
            database.execute(
                "$insert 12, 0, 450 FROM users WHERE username = 'Ash'",
                "$insert 12, 0, 0 FROM users WHERE username = 'Misty'",
                "$insert 99, 0, 100000 FROM users WHERE username = 'Brock'",
            )

            migrate(database)

            // Ash: 450 - 210 (level 12) - 220 (level 13) leaves 20 inside level 14
            assertEquals(
                listOf("Ash 14 20", "Brock 100 0", "Misty 12 0"),
                database.queryRows(
                    "SELECT username || ' ' || level || ' ' || points " +
                        "FROM reputation JOIN users ON users.id = user_id ORDER BY username",
                ),
            )
        }
    }

    @Test
    fun `nobody has two caught copies of a legendary, those from before included, but may repeat it otherwise`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("50").load().migrate()
            database.insertUser("Ash", "hash")
            var slot = 0
            fun add(species: Int, vararg marks: String) {
                val columns = listOf("user_id", "pokemon_id", "box_number", "box_slot", "level", "nature", "ability", "moves")
                val values = "id, $species, 1, ${slot++}, 5, 'hardy', 'pressure', 'tackle'" + ", TRUE".repeat(marks.size)
                database.execute("INSERT INTO pokemon_copies (${(columns + marks).joinToString()}) SELECT $values FROM users")
            }
            val legendaries = listOf(144, 145, 146, 150, 151)
            (legendaries + listOf(149, 25, 25)).forEach { add(it) }
            add(150, "from_reward")

            migrate(database)

            assertEquals(
                listOf("144", "145", "146", "150", "150", "151"),
                database.queryRows("SELECT pokemon_id FROM pokemon_copies WHERE legendary ORDER BY pokemon_id"),
            )
            // Also one of a species turned on later, which the index knows nothing of
            add(251, "legendary")
            for (species in legendaries + 251) {
                val error = assertFailsWith<SQLException> { add(species, "legendary") }
                assertEquals("23505", error.sqlState)
                add(species, "legendary", "from_reward")
                add(species, "legendary", "from_friend")
            }
            add(25)
        }
    }

    @Test
    fun `the teams for the even battles take any species, the API being who tells which there are`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            migrate(database)
            database.insertUser("Ash", "hash")
            database.execute("INSERT INTO friend_teams (user_id) SELECT id FROM users")
            fun add(species: Int) = database.execute(
                "INSERT INTO friend_team_pokemon SELECT id, 0, $species, FALSE, 'hardy', 'pressure', " +
                    "0, 0, 0, 0, 0, 0, 'tackle' FROM friend_teams",
            )
            assertEquals("23514", assertFailsWith<SQLException> { add(0) }.sqlState)
            add(649)
        }
    }

    /** Those tests look at users, which the migration that deletes every account would remove. */
    @Test
    fun `the global items stop being held, and nobody loses one`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("59").load().migrate()
            val lines = """[{"pokemonId":25,"shiny":false,"level":5,"heldItem":"lucky-egg","quantity":1},""" +
                """{"pokemonId":25,"shiny":false,"level":5,"quantity":2},{"itemId":"poke-ball","quantity":10},""" +
                """{"pokemonId":1,"shiny":false,"level":5,"heldItem":"leftovers","quantity":1}]"""
            database.execute(
                "INSERT INTO users (username, password_hash, email_hash) VALUES ('ash', 'x', 'a'), ('brock', 'x', 'b')",
                // One that already has its row and one that only holds it
                "INSERT INTO held_items (user_id, item_id) VALUES (1, 'lucky-egg'), (1, 'leftovers')",
                "INSERT INTO pokemon_copies (user_id, pokemon_id, team_slot, level, nature, ability, moves, held_item) VALUES " +
                    "(1, 25, 0, 5, 'hardy', 'static', 'growl', 'lucky-egg'), (1, 1, 1, 5, 'hardy', 'overgrow', 'growl', 'leftovers'), " +
                    "(2, 25, 0, 5, 'hardy', 'static', 'growl', 'amulet-coin'), (2, 1, 1, 5, 'hardy', 'overgrow', 'growl', NULL)",
                "INSERT INTO friend_teams (user_id) VALUES (1)",
                "INSERT INTO friend_team_pokemon (team_id, position, pokemon_id, shiny, nature, ability, moves, " +
                    "hp_points, attack_points, defense_points, special_attack_points, special_defense_points, speed_points, held_item) " +
                    "VALUES (1, 0, 25, FALSE, 'hardy', 'static', 'growl', 0, 0, 0, 0, 0, 0, 'amulet-coin')",
                "INSERT INTO batch_sets (name, icon, resources) VALUES ('Prize', 'x', '$lines')",
                "UPDATE starting_batch SET resources = " +
                    """'[{"pokemonId":4,"shiny":false,"level":5,"heldItem":"amulet-coin","quantity":1},{"itemId":"amulet-coin","quantity":1}]'""",
            )

            migrate(database)

            assertEquals(
                listOf("1|leftovers|true", "1|lucky-egg|true", "2|amulet-coin|true"),
                database.queryRows("SELECT user_id || '|' || item_id || '|' || enabled FROM held_items ORDER BY user_id, item_id"),
            )
            assertEquals(
                listOf("null", "leftovers", "null", "null"),
                database.queryRows("SELECT COALESCE(held_item, 'null') FROM pokemon_copies ORDER BY id"),
            )
            assertEquals(
                listOf("null"),
                database.queryRows("SELECT COALESCE(held_item, 'null') FROM friend_team_pokemon"),
            )
            // Two lines that only differed by the egg are one, and the egg is given on its own
            assertEquals(
                listOf(
                    """[{"level": 5, "shiny": false, "quantity": 3, "pokemonId": 25}, {"itemId": "poke-ball", "quantity": 10}, """ +
                        """{"level": 5, "shiny": false, "heldItem": "leftovers", "quantity": 1, "pokemonId": 1}, """ +
                        """{"itemId": "lucky-egg", "quantity": 1}]""",
                ),
                database.queryRows("SELECT resources FROM batch_sets"),
            )
            assertEquals(
                listOf("""[{"level": 5, "shiny": false, "quantity": 1, "pokemonId": 4}, {"itemId": "amulet-coin", "quantity": 1}]"""),
                database.queryRows("SELECT resources FROM starting_batch"),
            )
        }
    }

    @Test
    fun `who claimed levels or won medals before the Rare Candy gets them, once`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("63").load().migrate()
            database.execute(
                "INSERT INTO users (username, password_hash, email_hash) VALUES ('ash', 'x', 'a'), ('brock', 'x', 'b'), ('gary', 'x', 'c')",
                // 1 for the level 5 and for the 15, 3 for the 10
                "INSERT INTO reputation_reward_claims VALUES (1, 4, now()), (1, 5, now()), (1, 10, now()), (1, 15, now())",
                // Two leaders of one medal give it once; the same medal of the hard league is another one
                "INSERT INTO gym_wins (user_id, difficulty, leader, won_at) VALUES (1, 'normal', 'brock', now()), " +
                    "(1, 'normal', 'falkner', now()), (1, 'normal', 'misty', now()), (1, 'hard', 'brock', now())",
                "INSERT INTO reputation_reward_claims VALUES (3, 4, now())",
            )
            // Every leader of the game gives its medal
            val leaders = Gyms.load().leaders
            database.execute(
                "INSERT INTO gym_wins (user_id, difficulty, leader, won_at) SELECT 2, 'normal', unnest(ARRAY[" +
                    leaders.joinToString { "'${it.id}'" } + "]), now()",
            )

            migrate(database)

            assertEquals(
                listOf("1|rare-candy|11", "2|rare-candy|16"),
                database.queryRows("SELECT user_id || '|' || item_id || '|' || quantity FROM inventory_items ORDER BY user_id"),
            )
        }
    }

    private fun migrateBeforeAccountsWereDeleted(database: DataSource) {
        Flyway.configure().dataSource(database).target("20").load().migrate()
    }

    private fun DataSource.execute(vararg statements: String) {
        connection.use { connection ->
            connection.createStatement().use { statement -> statements.forEach { statement.executeUpdate(it) } }
        }
    }

    private fun DataSource.queryRows(sql: String): List<String> = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery(sql)
            buildList { while (rows.next()) add(rows.getString(1)) }
        }
    }

    private fun DataSource.insertUser(username: String, emailHash: String) {
        connection.use { connection ->
            connection.prepareStatement(
                "INSERT INTO users (username, email_hash, password_hash) VALUES (?, ?, 'hash')",
            ).use { statement ->
                statement.setString(1, username)
                statement.setString(2, emailHash)
                statement.executeUpdate()
            }
        }
    }

    private fun DataSource.describeSchema(): String = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery(
                """
                SELECT table_name, column_name, data_type, is_nullable
                FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name <> 'flyway_schema_history'
                ORDER BY table_name, ordinal_position
                """.trimIndent(),
            )
            buildList {
                while (rows.next()) {
                    val nullable = if (rows.getString("is_nullable") == "YES") "null" else "not null"
                    add(
                        "${rows.getString("table_name")}.${rows.getString("column_name")} " +
                            "${rows.getString("data_type")} $nullable",
                    )
                }
            }.joinToString("\n")
        }
    }
}
