package dev.pokegame.battle

import dev.pokegame.support.copies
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
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class ZoneBattleRoutesTest {
    private val closed = """409 {"error":"That zone is not open yet","code":"ZONE_CLOSED"}"""
    private val noZone = """400 {"error":"There is no such zone in that mode","code":"NO_ZONE"}"""

    @Test
    fun `a battle in a zone is against one of its rivals, and tells the zone also after a reload`() = withApi { database ->
        val ash = trainer(database, level = 60, reputation = 22, streak = 2)

        val trainer = start(ash, "story", "costa")
        val battle = trainer.jsonObject()

        assertEquals(HttpStatusCode.Created, trainer.status)
        assertEquals("costa", battle.string("zone"))
        assertEquals("""{"min":18,"max":26}""", battle["zoneLevels"].toString())
        assertEquals("NORMAL", battle.string("difficulty"))
        assertEquals(10, battle.int("streakBonus"))
        assertTrue(battle.string("trainer") in setOf("YOUNGSTER", "BUG_CATCHER", "BLACK_BELT", "EXPERT"))
        assertEquals(4, battle.rivals().size)
        assertTrue(battle.rivals().all { it.int("level") in 18..26 })
        assertEquals(JsonObject(battle - "events"), current(ash, "story").jsonObject())

        val wild = start(ash, "wild", "pradera").jsonObject()
        assertEquals("pradera", wild.string("zone"))
        assertEquals(0, wild.int("streakBonus"))
        assertFalse("trainer" in wild)
        assertTrue(wild.rivals().single().int("level") in 2..8)
        assertEquals("pradera", current(ash, "wild").jsonObject().string("zone"))
    }

    @Test
    fun `without a zone everything goes on as before`() = withApi { database ->
        val ash = trainer(database, level = 60, reputation = 100, streak = 2)

        for (mode in listOf("story", "arcade", "wild")) {
            val battle = start(ash, mode).jsonObject()
            assertEquals(JsonNull, battle["zone"])
            assertFalse("zoneLevels" in battle)
            assertEquals("VERY_HARD", battle.string("difficulty"))
            assertEquals(0, battle.int("streakBonus"))
            assertTrue(battle.rivals().all { it.int("level") >= 58 })
            // The streak counts for them until something ends it
            if (mode == "story") assertTrue(battle.rivals().all { it.int("level") == 65 })
        }
    }

    @Test
    fun `there are no zones in the arcade, nor others than those of the table`() = withApi { database ->
        val ash = trainer(database, reputation = 100)

        assertEquals(noZone, start(ash, "arcade", "pradera").describe())
        assertEquals(noZone, start(ash, "story", "jungla").describe())
        assertEquals(noZone, start(ash, "wild", "").describe())
        assertEquals(HttpStatusCode.NotFound, current(ash, "story").status)
    }

    @Test
    fun `a closed zone starts nothing and leaves the battle there was and its streak as they were`() = withApi { database ->
        val ash = trainer(database, reputation = 19, streak = 4)
        val before = start(ash, "story", "bosque").jsonObject()

        assertEquals(closed, start(ash, "story", "costa").describe())
        assertEquals(closed, start(ash, "wild", "dragon").describe())

        val after = current(ash, "story").jsonObject()
        assertEquals(JsonObject(before - "events"), after)
        assertEquals(4, after.int("streak"))

        database.run("UPDATE reputation SET level = 20")
        assertEquals("costa", start(ash, "story", "costa").jsonObject().string("zone"))
    }

    @Test
    fun `a team is needed in the zones too`() = withApi {
        val ash = registerAndGetToken("ash")

        assertEquals("""409 {"error":"You need a team to battle","code":"NO_TEAM"}""", start(ash, "story", "pradera").describe())
    }

    @Test
    fun `the streak there was when it started pays more, and the new one tells the extra of the next battle`() =
        withApi { database ->
            val ash = trainer(database)
            // A youngster with one of level 40 pays 10 + 40 / 2 = 30 where it is easy
            for ((streak, money, next) in listOf(Triple(0, 30, 5), Triple(2, 33, 15), Triple(9, 44, 50), Triple(40, 45, 50))) {
                database.run("UPDATE reputation SET battle_streak = $streak")
                val battle = start(ash, "story", "pradera").jsonObject()
                database.almostWon()
                // What changes meanwhile does not count
                database.run("UPDATE reputation SET battle_streak = $streak")

                val won = postJson(
                    "/api/battles/${battle.long("id")}/turn",
                    """{"version":1,"action":{"type":"move","move":"swift"}}""",
                    ash,
                ).jsonObject()

                val rewards = (won["events"] as JsonArray).map { it.jsonObject }.single { it.string("type") == "rewards" }
                assertEquals(money, rewards.int("money"), "streak $streak")
                val after = won["battle"]!!.jsonObject
                assertEquals("WON", after.string("outcome"))
                assertEquals(streak + 1, after.int("streak"))
                assertEquals(next, after.int("streakBonus"))
                assertEquals("pradera", after.string("zone"))
            }
        }

    /** An account with a Charmander, a Bulbasaur, a Squirtle and a Pikachu of that level as its team */
    private suspend fun ApplicationTestBuilder.trainer(
        database: DataSource,
        level: Int = 15,
        reputation: Int = 1,
        streak: Int = 0,
    ): String {
        val token = registerAndGetToken("ash")
        giveCopies(token, listOf(CHARMANDER, 1, 7, 25))
        database.run("UPDATE pokemon_copies SET level = $level, moves = 'swift', ability = 'blaze'")
        database.run("INSERT INTO reputation (user_id, level, battle_streak) SELECT id, $reputation, $streak FROM users")
        val ids = client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().map { it.long("id") }
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":$ids}""")
        }
        return token
    }

    private suspend fun ApplicationTestBuilder.start(token: String, mode: String, zone: String? = null) =
        postJson("/api/battles", if (zone == null) """{"mode":"$mode"}""" else """{"mode":"$mode","zone":"$zone"}""", token)

    private suspend fun ApplicationTestBuilder.current(token: String, mode: String) =
        client.get("/api/battles/current?mode=$mode") { bearerAuth(token) }

    private fun JsonObject.rivals() = (this["rival"]!!.jsonObject["members"] as JsonArray).map { it.jsonObject }

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    /** The saved battle is against a youngster with a single Rattata of level 40, about to faint */
    private fun DataSource.almostWon() {
        connection.use { connection ->
            val saved = connection.createStatement().use { statement ->
                statement.executeQuery("SELECT state FROM battles").use {
                    it.next()
                    Json.decodeFromString<BattleState>(it.getString(1))
                }
            }
            val rival = combatant(pokemon(RATTATA, 40, "splash")).copy(hp = 1)
            val state = saved.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }
                .copy(rival = Team(listOf(rival)), rules = saved.rules.copy(trainer = TrainerCategory.YOUNGSTER))
            connection.prepareStatement("UPDATE battles SET state = ?").use {
                it.setString(1, Json.encodeToString(state))
                it.executeUpdate()
            }
        }
    }
}
