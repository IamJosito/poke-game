package dev.pokegame.tokens

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.pokemon
import dev.pokegame.daycare.give
import dev.pokegame.daycare.hatch
import dev.pokegame.daycare.leave
import dev.pokegame.daycare.run
import dev.pokegame.daycare.strings
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.catchWild
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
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
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

private const val PIKACHU = 25
private const val CHARMANDER = 4
private const val DITTO = 132
private const val RATTATA = 19
private const val FIGHT = """{"type":"move","move":"swift"}"""

private val EIGHT_MEDALS = listOf("brock", "misty", "whitney", "morty", "norman", "winona", "pryce", "clair")

/** The ways of getting shiny tokens besides catching shinies and the reputation. */
class ShinyTokensTest {
    @Test
    fun `the week starts on Monday at midnight in Spain, also when the clocks change`() {
        fun week(instant: String) = tokenWeek(Instant.parse(instant))

        // In winter Spain is an hour ahead of UTC
        assertEquals("2027-01-04", week("2027-01-10T22:59:59Z"))
        assertEquals("2027-01-11", week("2027-01-10T23:00:00Z"))
        // The Sunday the clocks go forward is still of its week, which ends two hours ahead
        assertEquals("2027-03-22", week("2027-03-28T21:59:59Z"))
        assertEquals("2027-03-29", week("2027-03-28T22:00:00Z"))
        // And when they go back
        assertEquals("2027-10-25", week("2027-10-31T22:59:59Z"))
        assertEquals("2027-11-01", week("2027-10-31T23:00:00Z"))
    }

    @Test
    fun `a new account has its three missions at zero`() = withApi {
        val ash = registerAndGetToken("ash")

        assertEquals(
            """200 {"missions":[{"id":"catch-wild","progress":0,"goal":30,"tokens":1},""" +
                """{"id":"beat-trainers","progress":0,"goal":20,"tokens":1},""" +
                """{"id":"hatch-eggs","progress":0,"goal":3,"tokens":1}]}""",
            missions(ash),
        )
        assertEquals(0, tokens(ash))
        assertEquals("""401 {"error":"login required"}""", client.get("/api/shiny-tokens").describe())
    }

    @Test
    fun `who already had medals and the Champion is paid once`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        EIGHT_MEDALS.forEach { database.beat(it, "normal") }
        EIGHT_MEDALS.take(3).forEach { database.beat(it, "hard") }
        database.champion("normal")
        database.champion("hard")
        database.champion("hard")

        // 8 medals, 3 hard ones at 2 each and the Champion of both
        val due = 8 + 6 + 10
        val answers = coroutineScope { List(8) { async { tokens(ash) } }.awaitAll() }

        assertEquals(List(8) { due }, answers)
        missions(ash)
        assertEquals(due, tokens(ash))
    }

    @Test
    fun `every 100 species give 3 tokens once, even if they are lost and had again`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        giveCopies(ash, (1..99).toList())
        assertEquals(0, tokens(ash))

        giveCopies(ash, listOf(100))
        assertEquals(3, tokens(ash))

        database.run("DELETE FROM pokemon_copies WHERE pokemon_id > 50")
        assertEquals(3, tokens(ash))
        giveCopies(ash, (51..200).toList())
        assertEquals(6, tokens(ash))
    }

    @Test
    fun `30 catches of the week give a token at once, and only one`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        catchWild(ash, database)
        assertContains(missions(ash), """"id":"catch-wild","progress":1,""")
        database.run("UPDATE weekly_mission_progress SET progress = 29")

        coroutineScope { List(4) { async { catchWild(ash, database) } }.awaitAll() }

        assertContains(missions(ash), """"id":"catch-wild","progress":30,""")
        val shinies = database.strings("SELECT count(*) FROM pokemon_copies WHERE shiny").single().toInt()
        assertEquals(1 + shinies, tokens(ash))
    }

    @Test
    fun `a new week starts the missions over`() {
        val clock = TestClock(Instant.parse("2027-01-10T22:50:00Z"))
        withApi(clock) { database ->
            val ash = registerAndGetToken("ash")
            catchWild(ash, database)
            assertContains(missions(ash), """"id":"catch-wild","progress":1,""")

            clock.advance(Duration.ofMinutes(20))

            assertContains(missions(ash), """"id":"catch-wild","progress":0,""")
        }
    }

    @Test
    fun `battles won against trainers count, also repeated, and a wild one does not`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        giveCopies(ash, listOf(PIKACHU))
        database.run("UPDATE pokemon_copies SET level = 55, experience = 0, moves = 'swift', team_slot = 0, box_number = NULL, box_slot = NULL")

        win(ash, database, """{"mode":"story"}""")
        win(ash, database, """{"mode":"story"}""")
        win(ash, database, """{"mode":"wild"}""")
        win(ash, database, """{"mode":"arcade"}""")

        assertContains(missions(ash), """"id":"beat-trainers","progress":2,""")
    }

    @Test
    fun `beating a gym leader pays its medal once`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val copy = giveCopies(ash, listOf(PIKACHU)).toString().substringAfter(""""id":""").substringBefore(',')
        database.run("UPDATE pokemon_copies SET level = 55, experience = 0, moves = 'swift'")
        val leader = """{"mode":"gym","leader":"brock","team":[$copy]}"""

        assertEquals(1, win(ash, database, leader)["wallet"]!!.jsonObjectValue().int("shinyTokens"))
        assertEquals(1, win(ash, database, leader)["wallet"]!!.jsonObjectValue().int("shinyTokens"))

        assertContains(missions(ash), """"id":"beat-trainers","progress":2,""")
    }

    @Test
    fun `the third egg of the week gives a token, and one hatched shiny gives none`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val (charmander, ditto) = give(ash, CHARMANDER, DITTO)
        val pair = leave(ash, charmander, ditto).substringBefore(""","slot"""").substringAfterLast(':')

        repeat(4) {
            database.run(
                """INSERT INTO daycare_eggs (pair_id, hatchling, wins, battles_needed)
                SELECT id, '{"pokemon":{"pokemonId":4,"shiny":true,"level":1,"nature":"bold","ability":"blaze","gender":"male","moves":["scratch"]},"natureFrom":' || first_copy_id || ',"abilityFrom":null,"moves":[]}', 4, 4
                FROM daycare_pairs""",
            )
            assertContains(hatch(ash, pair), "200 ")
        }

        assertContains(missions(ash), """"id":"hatch-eggs","progress":3,""")
        assertEquals(1, tokens(ash))
    }

    @Test
    fun `winning the tournament gives a token the first time of each week`() {
        val clock = TestClock(Instant.parse("2027-01-05T10:00:00Z"))
        withApi(clock) { database ->
            val ash = registerAndGetToken("ash")
            giveCopies(ash, listOf(PIKACHU))
            EIGHT_MEDALS.forEach { database.beat(it, "normal") }

            winTournament(ash, database)
            assertEquals(8 + 1, tokens(ash))
            winTournament(ash, database)
            assertEquals(8 + 1, tokens(ash))

            clock.advance(Duration.ofDays(6))
            winTournament(ash, database)
            assertEquals(8 + 2, tokens(ash))
        }
    }

    @Test
    fun `an admin reset forgets the progress and what was paid`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        catchWild(ash, database)
        giveCopies(ash, (1..100).toList())
        tokens(ash)
        promoteLocalAdmins(database, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        assertEquals("204", client.post("/api/admin/users/1/reset") { bearerAuth(ash) }.describe())

        assertContains(missions(ash), """"id":"catch-wild","progress":0,""")
        assertEquals(listOf("0"), database.strings("SELECT count(*) FROM shiny_token_claims"))
        assertEquals(0, tokens(ash))
    }

    @Test
    fun `after a reset the kept medals and Champion pay again, once`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        EIGHT_MEDALS.forEach { database.beat(it, "normal") }
        database.champion("normal")
        assertEquals(8 + 5, tokens(ash))
        promoteLocalAdmins(database, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        assertEquals("204", client.post("/api/admin/users/1/reset") { bearerAuth(ash) }.describe())

        assertEquals(8 + 5, tokens(ash))
        missions(ash)
        assertEquals(8 + 5, tokens(ash))
    }

    private suspend fun ApplicationTestBuilder.missions(token: String) =
        client.get("/api/shiny-tokens") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.tokens(token: String) =
        client.get("/api/wallet") { bearerAuth(token) }.jsonObject().int("shinyTokens")

    private fun kotlinx.serialization.json.JsonElement.jsonObjectValue() = this as JsonObject

    private fun DataSource.beat(leader: String, difficulty: String) =
        run("INSERT INTO gym_wins (user_id, difficulty, leader, won_at) SELECT id, '$difficulty', '$leader', now() FROM users")

    private fun DataSource.champion(difficulty: String) = run(
        "INSERT INTO hall_of_fame (user_id, difficulty, rivals, team, entered_at) " +
            "SELECT id, '$difficulty', 'x', '[]', now() FROM users",
    )

    /** Starts that battle, leaves the rival about to faint and wins it */
    private suspend fun ApplicationTestBuilder.win(token: String, database: DataSource, start: String): JsonObject {
        val battle = postJson("/api/battles", start, token).jsonObject()
                database.almostWon(battle.long("id"))
        return postJson(
            "/api/battles/${battle.long("id")}/turn",
            """{"version":${battle.int("version")},"action":$FIGHT}""",
            token,
        ).jsonObject()
    }

    private suspend fun ApplicationTestBuilder.winTournament(token: String, database: DataSource) {
        postJson("/api/tournament", "", token)
        repeat(4) { win(token, database, """{"mode":"tournament"}""") }
    }

    private fun DataSource.almostWon(id: Long) {
        val saved = Json.decodeFromString<BattleState>(strings("SELECT state FROM battles WHERE id = $id").single())
        val fighter = combatant(pokemon(PIKACHU, 50, "swift"))
        val state = saved.copy(
            player = Team(listOf(fighter.copy(stats = fighter.stats.copy(speed = 999)))),
            rival = Team(listOf(combatant(pokemon(RATTATA, 40, "splash")).copy(hp = 1))),
        )
        connection.use { connection ->
            connection.prepareStatement("UPDATE battles SET state = ? WHERE id = $id").use {
                it.setString(1, Json.encodeToString(state))
                it.executeUpdate()
            }
        }
    }
}
