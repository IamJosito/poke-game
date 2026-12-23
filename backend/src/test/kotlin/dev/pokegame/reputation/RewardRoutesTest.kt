package dev.pokegame.reputation

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.support.bool
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class RewardRoutesTest {
    @Test
    fun `the rewards need a session`() = withApi {
        assertEquals("""401 {"error":"login required"}""", client.get("/api/reputation/rewards").describe())
        assertEquals("""401 {"error":"login required"}""", client.post("/api/reputation/rewards/1/claim").describe())
    }

    @Test
    fun `lists the hundred levels, the reached ones to claim`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reachLevel(8)

        val answer = rewards(ash)

        assertEquals(8, answer.int("level"))
        assertEquals(8, answer.int("pending"))
        assertEquals(false, answer.bool("boxesFull"))
        val levels = answer.levels()
        assertEquals((1..100).toList(), levels.map { it.int("level") })
        assertEquals(List(8) { "claimable" } + List(92) { "locked" }, levels.map { it.string("state") })
        assertEquals(
            """{"level":1,"milestone":false,"state":"claimable","items":[{"id":"poke-ball","quantity":2}],""" +
                """"money":0,"shinyTokens":0,"pokemon":[]}""",
            levels.first().toString(),
        )
    }

    @Test
    fun `a new user can claim level 1`() = withApi {
        val ash = registerAndGetToken("ash")

        val answer = rewards(ash)

        assertEquals(1, answer.int("pending"))
        assertEquals("claimable", answer.levels().first().string("state"))
    }

    @Test
    fun `claiming gives the items, money and tokens of both parts once`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reachLevel(60)

        val claimed = claim(ash, 60)

        val level = checkNotNull(RewardTable.load().level(60)).total
        assertEquals(
            """200 {"reward":{"level":60,"milestone":true,"state":"claimed",""" +
                """"items":[${level.items.joinToString(",") { """{"id":"${it.id}","quantity":${it.quantity}}""" }}],""" +
                """"money":${level.money},"shinyTokens":2,"pokemon":[]},"pending":59,""" +
                """"wallet":{"pokedollars":${level.money},"shinyTokens":2}}""",
            claimed,
        )
        assertEquals(level.items.associate { it.id to it.quantity }, database.items())
        assertEquals("""409 {"error":"reward already claimed"}""", claim(ash, 60))
        assertEquals(level.items.associate { it.id to it.quantity }, database.items())
        val after = rewards(ash)
        assertEquals(59, after.int("pending"))
        assertEquals("claimed", after.levels()[59].string("state"))
    }

    @Test
    fun `two claims at once give the reward only once`() = withApi { database ->
        val ash = registerAndGetToken("ash")

        val answers = coroutineScope { List(6) { async { claim(ash, 1) } }.awaitAll() }

        assertEquals(listOf("200") + List(5) { "409" }, answers.map { it.take(3) }.sorted())
        assertEquals(mapOf("poke-ball" to 2), database.items())
    }

    @Test
    fun `refuses a level not reached and one that does not exist`() = withApi { database ->
        val ash = registerAndGetToken("ash")

        assertEquals("""403 {"error":"level not reached"}""", claim(ash, 2))
        listOf("0", "101", "abc").forEach {
            assertEquals("""404 {"error":"reward not found"}""", claim(ash, it))
        }
        assertEquals(emptyMap(), database.items())
    }

    @Test
    fun `the last level gives the five shiny legendaries, also to who has one`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reachLevel(100)
        database.fill(1, pokemonId = 150)

        val claimed = claim(ash, 100)

        assertEquals("200", claimed.take(3))
        val copies = client.get("/api/captures/copies") { bearerAuth(ash) }.jsonObject().copies()
        assertEquals(listOf(150, 151, 150, 144, 145, 146), copies.map { it.int("pokemonId") })
        val given = copies.drop(1)
        assertEquals(List(5) { true }, given.map { it.bool("shiny") })
        assertEquals(List(5) { 100 }, given.map { it.int("level") })
        assertEquals(List(5) { false }, given.map { it.bool("fromAdmin") })
        assertEquals(List(5) { "ash" }, given.map { it.string("originalTrainer") })
        assertEquals("""409 {"error":"reward already claimed"}""", claim(ash, 100))
    }

    @Test
    fun `the last level waits for five free slots`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reachLevel(100)
        database.fill(1196, pokemonId = 16)

        assertEquals(true, rewards(ash).bool("boxesFull"))
        assertEquals("""422 {"error":"boxes full"}""", claim(ash, 100))
        assertEquals("claimable", rewards(ash).levels().last().string("state"))
        // Levels without Pokémon do not need room
        assertEquals("200", claim(ash, 1).take(3))

        database.execute("DELETE FROM pokemon_copies WHERE box_number = 1 AND box_slot = 0")

        assertEquals(false, rewards(ash).bool("boxesFull"))
        assertEquals("200", claim(ash, 100).take(3))
    }

    @Test
    fun `an account that claimed the levels long ago still chooses a rare item in each, once`() =
        withApi { database ->
            val ash = registerAndGetToken("ash")
            database.reachLevel(52)
            database.claimAll(52)

            val before = rewards(ash)
            assertEquals(2, before.int("pending"))
            assertEquals(listOf(30, 50, 70, 90), before.levels().filter { "choice" in it.keys }.map { it.int("level") })
            assertEquals("claimed", before.levels()[29].string("state"))
            assertEquals("""{"state":"locked","options":[],"money":null}""", before.levels()[69]["choice"].toString())
            val options = before.options(30)
            assertEquals(3, options.toSet().size)
            assertTrue(HeldItemCatalog.RARE_IDS.containsAll(options))
            // Asking again does not change them
            assertEquals(options, rewards(ash).options(30))

            val answers = coroutineScope { options.map { async { choose(ash, 30, it) } }.awaitAll() }
            assertEquals(listOf("200", "409", "409"), answers.map { it.take(3) }.sorted())
            assertEquals("""409 {"error":"rare item already chosen"}""", choose(ash, 30, options[0]))
            val chosen = database.objects().single()
            assertTrue(chosen in options)
            val answer = Json.parseToJsonElement(answers.single { it.startsWith("200") }.drop(4)) as JsonObject
            assertEquals(chosen, answer.string("itemId"))
            assertEquals(JsonNull, answer["money"])
            assertEquals(1, answer.int("pending"))
            val reward = answer["reward"] as JsonObject
            assertEquals("""{"state":"claimed","options":[],"money":null}""", reward["choice"].toString())

            val other = rewards(ash).options(50)
            assertTrue(chosen !in other)
            assertEquals("200", choose(ash, 50, other[2]).take(3))
            assertEquals(setOf(chosen, other[2]), database.objects().toSet())
            assertEquals(0, rewards(ash).int("pending"))
            assertEquals(emptyMap(), database.items())
        }

    @Test
    fun `a level with both parts to claim waits once until both are claimed`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reachLevel(30)
        database.claimAll(29)
        assertEquals(1, rewards(ash).int("pending"))

        val claimed = claim(ash, 30)
        assertTrue("\"pending\":1," in claimed, claimed)
        assertTrue("\"choice\":{\"state\":\"claimable\",\"options\":[\"" in claimed, claimed)

        assertTrue("\"pending\":0," in choose(ash, 30, rewards(ash).options(30)[0]))
        assertEquals(0, rewards(ash).int("pending"))
    }

    @Test
    fun `an option won meanwhile gives its place to another one`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reachLevel(30)
        val options = rewards(ash).options(30)

        database.own(listOf(options[1]))

        assertEquals("""400 {"error":"not one of the options"}""", choose(ash, 30, options[1]))
        val next = rewards(ash).options(30)
        assertEquals(listOf(options[0], options[2]), listOf(next[0], next[2]))
        assertTrue(next[1] !in options)
    }

    @Test
    fun `with few rare items left there are fewer options, and with none it pays money once`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reachLevel(50)
        val left = listOf("leftovers", "life-orb")
        database.own(HeldItemCatalog.RARE_IDS - left.toSet())
        assertEquals(left.toSet(), rewards(ash).options(30).toSet())
        // While there is something to choose, money is not an option
        assertEquals("400", choose(ash, 30, null).take(3))

        database.own(left)

        val choice = rewards(ash).levels()[29]["choice"].toString()
        assertEquals("""{"state":"claimable","options":[],"money":10000}""", choice)
        assertEquals("400", choose(ash, 30, "leftovers").take(3))
        val answers = coroutineScope { List(2) { async { choose(ash, 30, null) } }.awaitAll() }.sorted()
        assertTrue(answers[0].startsWith("""200 {"itemId":null,"money":10000,"""), answers[0])
        assertTrue(answers[0].endsWith(""""wallet":{"pokedollars":10000,"shinyTokens":0}}"""), answers[0])
        assertEquals("""409 {"error":"rare item already chosen"}""", answers[1])
        assertEquals("""{"state":"claimed","options":[],"money":null}""", rewards(ash).levels()[29]["choice"].toString())
    }

    @Test
    fun `refuses a choice without a session, before its level or where there is none`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.reachLevel(29)

        assertEquals(
            """401 {"error":"login required"}""",
            postJson("/api/reputation/rewards/30/choice", """{"itemId":"leftovers"}""").describe(),
        )
        assertEquals("""403 {"error":"level not reached"}""", choose(ash, 30, "leftovers"))
        for (level in listOf(29, 100, 101)) {
            assertEquals("""404 {"error":"reward not found"}""", choose(ash, level, "leftovers"))
        }
        assertEquals(emptyList(), database.objects())
    }

    private suspend fun ApplicationTestBuilder.choose(token: String, level: Int, itemId: String?): String =
        postJson(
            "/api/reputation/rewards/$level/choice",
            """{"itemId":${itemId?.let { "\"$it\"" }}}""",
            token,
        ).describe()

    private fun JsonObject.options(level: Int): List<String> {
        val choice = levels()[level - 1]["choice"] as JsonObject
        return (choice["options"] as JsonArray).map { (it as JsonPrimitive).content }
    }

    private fun DataSource.claimAll(until: Int) = execute(
        "INSERT INTO reputation_reward_claims SELECT id, n, now() FROM users, generate_series(1, $until) AS n",
    )

    private fun DataSource.own(items: Collection<String>) = items.forEach {
        execute("INSERT INTO held_items SELECT id, '$it' FROM users")
    }

    private fun DataSource.objects(): List<String> = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery("SELECT item_id FROM held_items")
            buildList { while (rows.next()) add(rows.getString(1)) }
        }
    }

    private suspend fun ApplicationTestBuilder.rewards(token: String): JsonObject =
        client.get("/api/reputation/rewards") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.claim(token: String, level: Any): String =
        client.post("/api/reputation/rewards/$level/claim") { bearerAuth(token) }.describe()

    private fun JsonObject.levels() = (this["rewards"] as JsonArray).map { it as JsonObject }

    private fun DataSource.reachLevel(level: Int) =
        execute("INSERT INTO reputation (user_id, level) SELECT id, $level FROM users")

    /** [count] copies of a species in the first slots of the Boxes */
    private fun DataSource.fill(count: Int, pokemonId: Int) = execute(
        "INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, level, nature, ability, moves) " +
            "SELECT id, $pokemonId, n / 30 + 1, n % 30, 5, 'hardy', 'keen-eye', 'tackle' " +
            "FROM users, generate_series(0, ${count - 1}) AS n",
    )

    private fun DataSource.execute(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private fun DataSource.items(): Map<String, Int> = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery("SELECT item_id, quantity FROM inventory_items")
            buildMap { while (rows.next()) put(rows.getString(1), rows.getInt(2)) }
        }
    }
}
