package dev.pokegame.challenge

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.pokemon
import dev.pokegame.gyms.Gyms
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.bool
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject

private const val PIKACHU = 25
private const val RATTATA = 19
private const val FIGHT = """{"type":"move","move":"swift"}"""
private const val DRAWN = "SELECT week || ' ' || leader || ' ' || team FROM weekly_challenges"

/** A Wednesday */
private val NOW = Instant.parse("2027-01-06T10:00:00Z")

class WeeklyChallengeTest {
    private val gyms = Gyms.load()

    @Test
    fun `without the upgrade there is no challenge and no battle, and buying it gives this week's`() =
        withApi { database ->
            val (ash, copy) = trainer(database, owned = false)

            assertTrue("weekly" !in gyms(ash))
            assertContains(start(ash, copy), "CHALLENGE_LOCKED")
            assertEquals(emptyList(), database.strings(DRAWN))

            database.run(
                "INSERT INTO wallets (user_id, pokedollars, shiny_tokens) SELECT id, 0, 10 FROM users " +
                    "ON CONFLICT (user_id) DO UPDATE SET shiny_tokens = 10",
            )
            assertContains(postJson("/api/shiny-shop/weekly-challenge/buy", "", ash).describe(), "200 ")

            val challenge = challenge(ash)
            assertEquals(false, challenge.bool("won"))
            assertEquals(1, gyms.leader(challenge.string("leader"))!!.medal)
            assertEquals(20, challenge.int("maxLevel") - 1)
        }

    @Test
    fun `the leader is one of the open medals, with as many Pokemon as in their gym`() = withApi { database ->
        val (ash, _) = trainer(database)
        database.run("INSERT INTO gym_wins (user_id, difficulty, leader, won_at) SELECT id, 'normal', 'brock', now() FROM users")

        val medals = List(30) {
            database.run("DELETE FROM weekly_challenges")
            val challenge = challenge(ash)
            val leader = gyms.leader(challenge.string("leader"))!!
            assertEquals(leader.team.size, challenge.int("teamSize"))
            assertEquals(leader.type, challenge.string("type"))
            leader.medal
        }

        assertEquals(setOf(1, 2), medals.toSet())
    }

    @Test
    fun `leader and team stay all week, after losing, reloading, opening a medal or changing the team`() =
        withApi(TestClock(NOW)) { database ->
            val (ash, copy) = trainer(database)
            val requests = coroutineScope { List(6) { async { challenge(ash) } }.awaitAll() }
            assertEquals(1, requests.toSet().size)
            val drawn = database.strings(DRAWN)
            assertEquals(1, drawn.size)

            val battle = battle(ash, copy)
            database.almostLost(battle.long("id"))
            assertContains(turn(ash, battle).toString(), "\"outcome\":\"LOST\"")
            database.run("INSERT INTO gym_wins (user_id, difficulty, leader, won_at) SELECT id, 'normal', 'brock', now() FROM users")
            database.run("UPDATE pokemon_copies SET level = 70")

            assertEquals(requests.first(), challenge(ash))
            assertEquals(drawn, database.strings(DRAWN))
            assertContains(start(ash, copy), "201 ")
        }

    @Test
    fun `a new one is drawn on Monday at midnight in Spain, also when the clocks change`() {
        val clock = TestClock(Instant.parse("2027-03-28T21:59:00Z"))
        withApi(clock) { database ->
            val (ash, _) = trainer(database)
            challenge(ash)
            assertTrue(database.strings(DRAWN).single().startsWith("2027-03-22 "))

            clock.advance(Duration.ofMinutes(1))
            challenge(ash)

            assertTrue(database.strings(DRAWN).single().startsWith("2027-03-29 "))
        }
    }

    @Test
    fun `winning gives the token and what repeating the leader gives, but no medal, and only once`() =
        withApi { database ->
            val (ash, copy) = trainer(database)
            val leader = gyms.leader(challenge(ash).string("leader"))!!
            val battle = battle(ash, copy)
            assertEquals("weekly", battle.string("mode"))
            assertEquals(leader.id, battle.string("leader"))
            database.almostWon(battle.long("id"))
            val tokens = wallet(ash).int("shinyTokens")

            val answers = coroutineScope { List(4) { async { turn(ash, battle) } }.awaitAll() }

            val won = answers.single { "gym" in it }
            val gym = won["gym"] as JsonObject
            assertEquals(false, gym.bool("firstWin"))
            assertEquals(JsonNull, gym["medal"] ?: JsonNull)
            assertEquals(gyms.reward(leader, firstWin = false).money, (gym["reward"] as JsonObject).int("money"))
            assertEquals(tokens + 1, wallet(ash).int("shinyTokens"))
            assertEquals(listOf("0"), database.strings("SELECT count(*) FROM gym_wins"))
            assertEquals(true, challenge(ash).bool("won"))
            assertContains(start(ash, copy), "CHALLENGE_WON")
            assertContains(
                client.get("/api/shiny-tokens") { bearerAuth(ash) }.describe(),
                """"id":"beat-trainers","progress":1,""",
            )
        }

    @Test
    fun `it pays as repeating the leader does with a streak and Fame, and the streak neither grows nor breaks`() =
        withApi { database ->
            val (ash, copy) = trainer(database)
            database.run("INSERT INTO reputation (user_id, level, battle_streak) SELECT id, 1, 7 FROM users")
            database.run("INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at) SELECT id, 'fame', now() FROM users")

            val lost = battle(ash, copy)
            database.almostLost(lost.long("id"))
            turn(ash, lost)
            assertEquals(listOf("7"), database.strings("SELECT battle_streak FROM reputation"))

            val battle = battle(ash, copy)
            database.almostWon(battle.long("id"))
            val won = turn(ash, battle)

            val reward = (won["gym"] as JsonObject)["reward"] as JsonObject
            assertEquals(0, reward.int("reputation"))
            assertEquals(listOf("7 0"), database.strings("SELECT battle_streak || ' ' || points FROM reputation"))
        }

    @Test
    fun `the global items count in it, as against a leader`() = withApi { database ->
        val (ash, copy) = trainer(database)
        database.run("INSERT INTO held_items (user_id, item_id) SELECT id, 'amulet-coin' FROM users")
        val leader = gyms.leader(challenge(ash).string("leader"))!!
        val battle = battle(ash, copy)
        database.almostWon(battle.long("id"))

        val won = turn(ash, battle)

        val reward = (won["gym"] as JsonObject)["reward"] as JsonObject
        assertEquals(gyms.reward(leader, firstWin = false).money * 2, reward.int("money"))
    }

    @Test
    fun `a battle started before Monday pays that week, and leaves the new one to be won`() {
        val clock = TestClock(Instant.parse("2027-01-10T22:50:00Z"))
        withApi(clock) { database ->
            val (ash, copy) = trainer(database)
            val tokens = wallet(ash).int("shinyTokens")
            val late = battle(ash, copy)
            database.almostWon(late.long("id"))

            clock.advance(Duration.ofMinutes(20))
            turn(ash, late)

            assertEquals(tokens + 1, wallet(ash).int("shinyTokens"))
            assertEquals(false, challenge(ash).bool("won"))
            val next = battle(ash, copy)
            database.almostWon(next.long("id"))
            turn(ash, next)
            assertEquals(tokens + 2, wallet(ash).int("shinyTokens"))
        }
    }

    @Test
    fun `it waits apart from the battles against the leaders, and can be gone on with`() = withApi { database ->
        val (ash, copy) = trainer(database)
        val weekly = battle(ash, copy)
        postJson("/api/battles", """{"mode":"gym","leader":"brock","team":[$copy]}""", ash)

        val current = client.get("/api/battles/current?mode=weekly") { bearerAuth(ash) }.jsonObject()

        assertEquals(weekly.long("id"), current.long("id"))
        assertNotEquals(
            current.long("id"),
            client.get("/api/battles/current?mode=gym") { bearerAuth(ash) }.jsonObject().long("id"),
        )
    }

    @Test
    fun `an admin reset forgets the challenge drawn`() = withApi { database ->
        val (ash, _) = trainer(database)
        challenge(ash)
        promoteLocalAdmins(database, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        assertEquals("204", client.post("/api/admin/users/1/reset") { bearerAuth(ash) }.describe())

        assertEquals(emptyList(), database.strings(DRAWN))
        assertTrue("weekly" !in gyms(ash))
    }

    /** An account with a level 20 Pikachu, its id, and the upgrade unless it is not [owned] */
    private suspend fun ApplicationTestBuilder.trainer(database: DataSource, owned: Boolean = true): Pair<String, Long> {
        val ash = registerAndGetToken("ash")
        val copy = (giveCopies(ash, listOf(PIKACHU))["copies"] as kotlinx.serialization.json.JsonArray)
            .first().let { (it as JsonObject).long("id") }
        database.run("UPDATE pokemon_copies SET level = 20, experience = 0, moves = 'swift'")
        if (owned) {
            database.run(
                "INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at) SELECT id, '$WEEKLY_CHALLENGE', now() FROM users",
            )
        }
        return ash to copy
    }

    private suspend fun ApplicationTestBuilder.gyms(token: String) =
        client.get("/api/gyms") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.challenge(token: String): JsonObject =
        gyms(token)["weekly"] as JsonObject

    private suspend fun ApplicationTestBuilder.wallet(token: String) =
        client.get("/api/wallet") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.start(token: String, copy: Long) =
        postJson("/api/battles", """{"mode":"weekly","team":[$copy]}""", token).describe()

    private suspend fun ApplicationTestBuilder.battle(token: String, copy: Long) =
        postJson("/api/battles", """{"mode":"weekly","team":[$copy]}""", token).jsonObject()

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject) = postJson(
        "/api/battles/${battle.long("id")}/turn",
        """{"version":${battle.int("version")},"action":$FIGHT}""",
        token,
    ).jsonObject()

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    private fun DataSource.strings(sql: String): List<String> = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use { buildList { while (it.next()) add(it.getString(1)) } }
        }
    }

    /** The leader has only a Rattata about to faint left */
    private fun DataSource.almostWon(id: Long) = rig(id, playerHp = null, rivalHp = 1)

    /** The same the other way round */
    private fun DataSource.almostLost(id: Long) = rig(id, playerHp = 1, rivalHp = null)

    private fun DataSource.rig(id: Long, playerHp: Int?, rivalHp: Int?) {
        val saved = Json.decodeFromString<BattleState>(strings("SELECT state FROM battles WHERE id = $id").single())
        fun side(species: Int, hp: Int?, speed: Int, move: String) =
            combatant(pokemon(species, 50, move)).let {
                Team(listOf(it.copy(hp = hp ?: it.hp, stats = it.stats.copy(speed = speed))))
            }
        // What the battle took from the account when it started stays
        val state = saved.copy(
            player = side(PIKACHU, playerHp, if (rivalHp != null) 999 else 1, "swift"),
            rival = side(RATTATA, rivalHp, if (rivalHp != null) 1 else 999, if (rivalHp != null) "splash" else "swift"),
        )
        connection.use { connection ->
            connection.prepareStatement("UPDATE battles SET state = ? WHERE id = $id").use {
                it.setString(1, Json.encodeToString(state))
                it.executeUpdate()
            }
        }
    }
}
