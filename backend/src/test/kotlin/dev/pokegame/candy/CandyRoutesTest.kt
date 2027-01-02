package dev.pokegame.candy

import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

private const val BULBASAUR = 1
private const val CHARMANDER = 4
private const val NINCADA = 290

class CandyRoutesTest {
    @Test
    fun `candies need a session`() = withApi {
        assertEquals("""401 {"error":"login required"}""", client.get("/api/candies").describe())
        assertEquals("""401 {"error":"login required"}""", use(null, 1, 1))
    }

    @Test
    fun `a candy raises one level with no experience in the new one`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val id = copy(ash, CHARMANDER)
        database.candies(3)
        database.run("UPDATE pokemon_copies SET experience = 20, nature = 'hardy'")

        val used = post(ash, id, 1)

        val step = used.steps().single()
        assertEquals(5, step.int("fromLevel"))
        assertEquals(6, step.int("level"))
        assertEquals(CHARMANDER, used.int("pokemonId"))
        assertEquals(JsonNull, step["into"])
        assertEquals(2, used.int("quantity"))
        assertTrue(step["after"]!!.jsonObject.int("hp") > step["before"]!!.jsonObject.int("hp"))
        assertEquals("6|0|4", database.one("SELECT concat_ws('|', level, experience, pokemon_id) FROM pokemon_copies"))
        assertEquals(2, state(ash).int("quantity"))
    }

    @Test
    fun `several candies evolve it at each level it reaches, one step after the other`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val id = copy(ash, CHARMANDER)
        database.candies(40)
        database.run("UPDATE pokemon_copies SET ability = 'solar-power', level = 14")
        assertEquals(
            """[{"copyId":$id,"level":16,"from":4,"pokemonId":5},{"copyId":$id,"level":36,"from":5,"pokemonId":6}]""",
            state(ash)["evolutions"].toString(),
        )

        val used = post(ash, id, 30)

        assertEquals(6, used.int("pokemonId"))
        assertEquals(
            listOf("14-16 4>5", "16-36 5>6", "36-44 6>null"),
            used.steps().map { "${it.int("fromLevel")}-${it.int("level")} ${it.int("from")}>${it["into"]}" },
        )
        assertEquals("6|44|solar-power", database.one("SELECT concat_ws('|', pokemon_id, level, ability) FROM pokemon_copies"))
    }

    @Test
    fun `many at once end as one by one`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val copies = (giveCopies(ash, listOf(CHARMANDER, CHARMANDER))["copies"] as JsonArray)
        val (together, apart) = copies.map { it.jsonObject.long("id") }
        database.candies(80)
        // Well past the level of the first evolution, as after taking an Everstone off: still one step a level
        database.run("UPDATE pokemon_copies SET level = 40, nature = 'hardy', ability = 'blaze'")

        post(ash, together, 3)
        repeat(3) { post(ash, apart, 1) }

        val kept = "SELECT concat_ws('|', pokemon_id, level, experience, ability) FROM pokemon_copies WHERE id = "
        assertEquals("6|43|0|blaze", database.one(kept + together))
        assertEquals(database.one(kept + together), database.one(kept + apart))
    }

    @Test
    fun `it takes one to the last level, through all it evolves into`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val id = copy(ash, CHARMANDER)
        database.candies(99)

        val used = post(ash, id, 95)

        assertEquals(listOf(16, 36, 100), used.steps().map { it.int("level") })
        assertEquals("6|100", database.one("SELECT concat_ws('|', pokemon_id, level) FROM pokemon_copies"))
        assertEquals("[]", state(ash)["evolutions"].toString())
    }

    @Test
    fun `an Everstone keeps it from evolving, and no evolution is said to be ahead`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val id = copy(ash, CHARMANDER)
        database.candies(40)
        database.run("UPDATE pokemon_copies SET held_item = 'everstone'")
        assertEquals("[]", state(ash)["evolutions"].toString())

        val used = post(ash, id, 40)

        assertEquals(45, used.steps().single().int("level"))
        assertEquals(CHARMANDER, used.int("pokemonId"))
    }

    @Test
    fun `evolving leaves behind what a battle would`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val id = copy(ash, NINCADA)
        database.candies(30)

        val used = post(ash, id, 25)

        assertEquals(291, used.int("pokemonId"))
        assertEquals(292, used.steps().first().int("shed"))
        // With the level it evolved at, not the one reached
        assertEquals("20", database.one("SELECT level FROM pokemon_copies WHERE pokemon_id = 292"))
    }

    @Test
    fun `it is refused at the last level, past it, or without candies, and nothing changes`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val id = copy(ash, BULBASAUR)
        database.candies(2)

        assertEquals("""409 {"error":"There are not that many Rare Candies","code":"NOT_ENOUGH_CANDIES"}""", use(ash, id, 3))
        database.run("UPDATE pokemon_copies SET level = 99")
        assertEquals("""409 {"error":"That Pokémon has not that many levels left","code":"LEVEL_LIMIT"}""", use(ash, id, 2))
        database.run("UPDATE pokemon_copies SET level = 100")
        assertEquals("""409 {"error":"That Pokémon is at the last level","code":"MAX_LEVEL"}""", use(ash, id, 1))
        assertEquals("""404 {"error":"There is no such Pokémon"}""", use(ash, id + 1, 1))
        val invalid = """400 {"error":"quantity must be between 1 and 99"}"""
        assertEquals(invalid, use(ash, id, 0))
        assertEquals(invalid, use(ash, id, 100))
        assertEquals("2", database.one("SELECT quantity FROM inventory_items WHERE item_id = 'rare-candy'"))
    }

    @Test
    fun `one on the farm, waiting for a friend or in a battle takes none`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        registerAndGetToken("brock")
        val copies = giveCopies(ash, listOf(BULBASAUR, CHARMANDER, BULBASAUR))["copies"] as JsonArray
        val (farm, gift, fighter) = copies.map { it.jsonObject.long("id") }
        database.candies(5)
        database.run("INSERT INTO farm_workers (user_id, copy_id) VALUES (1, $farm)")
        database.run("INSERT INTO friend_offers (sender_id, receiver_id, copy_id, created_at) VALUES (1, 2, $gift, now())")
        database.run("UPDATE pokemon_copies SET team_slot = 0, box_number = NULL, box_slot = NULL WHERE id = $fighter")
        assertEquals(201, postJson("/api/battles", """{"mode":"story"}""", ash).status.value)

        assertEquals("""409 {"error":"That Pokémon is busy","code":"COPY_WORKING"}""", use(ash, farm, 1))
        assertEquals("""409 {"error":"That Pokémon waits for a friend","code":"COPY_RESERVED"}""", use(ash, gift, 1))
        assertEquals("""409 {"error":"That Pokémon is in a battle","code":"COPY_IN_BATTLE"}""", use(ash, fighter, 1))
        assertEquals("[$fighter]", state(ash)["battling"].toString())
        assertEquals(5, state(ash).int("quantity"))
    }

    @Test
    fun `of two uses at once only what there is gets spent, and each level counts`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val id = copy(ash, BULBASAUR)
        database.candies(1)

        val once = coroutineScope { List(2) { async { use(ash, id, 1) } }.awaitAll() }

        assertEquals(listOf("200", "409"), once.map { it.take(3) }.sorted())
        assertEquals("6", database.one("SELECT level FROM pokemon_copies"))

        database.candies(4)
        val both = coroutineScope { List(2) { async { use(ash, id, 2) } }.awaitAll() }

        assertEquals(listOf("200", "200"), both.map { it.take(3) })
        assertEquals("10", database.one("SELECT level FROM pokemon_copies"))
        assertEquals("0", database.one("SELECT quantity FROM inventory_items WHERE item_id = 'rare-candy'"))
    }

    @Test
    fun `the shop sells them at 1000 each, as many as wanted`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        client.get("/api/inventory") { bearerAuth(ash) }
        database.run("INSERT INTO wallets (user_id, pokedollars) VALUES (1, 100000) ON CONFLICT (user_id) DO UPDATE SET pokedollars = 100000")

        val bought = postJson("/api/shop/checkout", """{"items":[{"kind":"item","id":"rare-candy","quantity":99}],"total":99000}""", ash)

        assertEquals(99000, bought.jsonObject().int("charged"))
        assertEquals(99, state(ash).int("quantity"))
        assertEquals("1000", database.one("SELECT pokedollars FROM wallets"))
        assertEquals(402, postJson("/api/shop/checkout", """{"items":[{"kind":"item","id":"rare-candy","quantity":2}]}""", ash).status.value)
        assertEquals(400, postJson("/api/shop/checkout", """{"items":[{"kind":"item","id":"potion","quantity":1}]}""", ash).status.value)
    }

    @Test
    fun `claiming a level gives its candies`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.run("INSERT INTO reputation (user_id, level) SELECT id, 10 FROM users")

        client.post("/api/reputation/rewards/5/claim") { bearerAuth(ash) }
        assertEquals(1, state(ash).int("quantity"))
        client.post("/api/reputation/rewards/10/claim") { bearerAuth(ash) }
        assertEquals(4, state(ash).int("quantity"))
    }

    @Test
    fun `resetting an account takes its candies`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.candies(7)
        promoteLocalAdmins(database, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        assertEquals(204, postJson("/api/admin/users/1/reset", "", ash).status.value)

        assertEquals(0, state(ash).int("quantity"))
    }

    private suspend fun ApplicationTestBuilder.copy(token: String, pokemonId: Int): Long =
        (giveCopies(token, listOf(pokemonId))["copies"] as JsonArray).single().jsonObject.long("id")

    private suspend fun ApplicationTestBuilder.use(token: String?, copyId: Long, quantity: Int): String =
        postJson("/api/candies/use", """{"copyId":$copyId,"quantity":$quantity}""", token).describe()

    private suspend fun ApplicationTestBuilder.post(token: String, copyId: Long, quantity: Int): JsonObject =
        postJson("/api/candies/use", """{"copyId":$copyId,"quantity":$quantity}""", token).jsonObject()

    private fun JsonObject.steps() = (this["steps"] as JsonArray).map { it.jsonObject }

    private suspend fun ApplicationTestBuilder.state(token: String): JsonObject =
        client.get("/api/candies") { bearerAuth(token) }.jsonObject()

    private fun DataSource.candies(quantity: Int) = run(
        "INSERT INTO inventory_items SELECT id, 'rare-candy', $quantity FROM users WHERE id = 1 " +
            "ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = $quantity",
    )

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    private fun DataSource.one(sql: String): String = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use {
                it.next()
                it.getString(1)
            }
        }
    }
}
