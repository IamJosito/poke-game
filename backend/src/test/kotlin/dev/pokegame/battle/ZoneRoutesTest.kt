package dev.pokegame.battle

import dev.pokegame.support.bool
import dev.pokegame.support.describe
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals

class ZoneRoutesTest {
    @Test
    fun `a session is required`() = withApi {
        assertEquals("""401 {"error":"login required"}""", client.get("/api/battles/zones").describe())
        assertEquals("""401 {"error":"login required"}""", client.post("/api/battles/zones/seen").describe())
    }

    @Test
    fun `a new user has only the first zone, with everything the page tells`() = withApi {
        val ash = registerAndGetToken("ash")

        val zones = zones(ash)

        assertEquals(1, zones.int("reputationLevel"))
        assertEquals(0, zones.int("streak"))
        assertEquals(0, zones.int("streakBonus"))
        assertEquals(listOf("pradera"), zones.idsWith("open"))
        assertEquals(
            """{"id":"pradera","number":1,"minLevel":2,"maxLevel":8,"reputation":1,""" +
                """"types":["normal","grass","flying"],"legendaries":false,"open":true,"isNew":false,""" +
                """"difficulty":"EASY","maxPokemon":3,"trainers":["YOUNGSTER","BUG_CATCHER","HIKER"]}""",
            zones.list().first().toString(),
        )
        assertEquals(listOf("ruinas", "nieve", "volcan", "dragon"), zones.idsWith("legendaries"))
    }

    @Test
    fun `the reputation opens the zones and the streak gives its extra`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reputation(22, streak = 2)

        val zones = zones(ash)

        assertEquals(22, zones.int("reputationLevel"))
        assertEquals(2, zones.int("streak"))
        assertEquals(10, zones.int("streakBonus"))
        assertEquals(15, zones.int("reputationMultiplier"))
        assertEquals(50, zones.int("maxReputationMultiplier"))
        assertEquals(
            """[{"from":0,"multiplier":15},{"from":3,"multiplier":20},{"from":6,"multiplier":25},""" +
                """{"from":10,"multiplier":30},{"from":20,"multiplier":40}]""",
            zones["reputationTiers"].toString(),
        )
        assertEquals(listOf("pradera", "bosque", "costa"), zones.idsWith("open"))
    }

    @Test
    fun `nothing is new the first time, however many zones are open`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reputation(50)

        assertEquals(emptyList(), zones(ash).idsWith("isNew"))
        assertEquals("204", see(ash))
        assertEquals(emptyList(), zones(ash).idsWith("isNew"))
    }

    @Test
    fun `a zone opened later is new until it is seen, once per account`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reputation(22)
        see(ash)

        database.reputation(33)
        assertEquals(listOf("cueva"), zones(ash).idsWith("isNew"))
        // Asking again changes nothing until it is told as seen
        assertEquals(listOf("cueva"), zones(ash).idsWith("isNew"))
        see(ash)
        assertEquals("204", see(ash))
        assertEquals(emptyList(), zones(ash).idsWith("isNew"))

        database.reputation(60)
        assertEquals(listOf("ruinas", "nieve"), zones(ash).idsWith("isNew"))
    }

    @Test
    fun `the zones seen by a user are not the ones of another`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        database.reputation(8)
        see(ash)
        see(misty)

        database.reputation(20)
        see(misty)

        assertEquals(listOf("costa"), zones(ash).idsWith("isNew"))
        assertEquals(emptyList(), zones(misty).idsWith("isNew"))
    }

    @Test
    fun `whether a zone is open for a user can be asked inside a transaction`() = withApi { database ->
        registerAndGetToken("ash")
        val userId = database.connection.use { connection ->
            connection.createStatement().executeQuery("SELECT id FROM users").let { it.next(); it.getLong(1) }
        }
        val table = BattleZones.load()
        fun open(id: String) = transaction(Database.connect(database)) { table.zone(id)!!.isOpenFor(userId) }

        assertEquals(listOf(true, false), listOf("pradera", "cueva").map(::open))
        database.reputation(33)
        assertEquals(listOf(true, false), listOf("cueva", "ruinas").map(::open))
    }

    private suspend fun ApplicationTestBuilder.zones(token: String): JsonObject =
        client.get("/api/battles/zones") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.see(token: String): String =
        client.post("/api/battles/zones/seen") { bearerAuth(token) }.describe()

    private fun JsonObject.list(): List<JsonObject> = getValue("zones").jsonArray.map { it.jsonObject }

    private fun JsonObject.idsWith(flag: String): List<String> =
        list().filter { it.bool(flag) }.map { it.string("id") }

    /** Every user is at that level, with that many story battles won in a row */
    private fun DataSource.reputation(level: Int, streak: Int = 0) {
        connection.use { connection ->
            connection.createStatement().use {
                it.executeUpdate(
                    "INSERT INTO reputation (user_id, level, battle_streak) SELECT id, $level, $streak FROM users " +
                        "ON CONFLICT (user_id) DO UPDATE SET level = $level, battle_streak = $streak",
                )
            }
        }
    }
}
