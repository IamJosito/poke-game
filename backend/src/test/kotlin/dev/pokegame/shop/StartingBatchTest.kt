package dev.pokegame.shop

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.bool
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.testGuestWallets
import dev.pokegame.support.valueOf
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Money
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject

private const val BATCH = """[{"itemId":"great-ball","quantity":3},{"itemId":"poke-ball","quantity":2},""" +
    """{"currency":"pokedollars","quantity":500},{"currency":"shinyTokens","quantity":4},""" +
    """{"pokemonId":25,"shiny":true,"level":5,"quantity":2},{"pokemonId":150,"shiny":false,"level":70,"quantity":3}]"""

/** What is given of [BATCH]: the unique Pokémon comes once. */
private val GIVEN = BATCH.replace(""""quantity":3}]""", """"quantity":1}]""")

private const val POKEBALLS = """[{"id":"great-ball","quantity":3},{"id":"poke-ball","quantity":2}]"""

class StartingBatchTest {
    @Test
    fun `a new account gets the starting batch once`() = withApi { dataSource ->
        changeStartingBatch(dataSource, BATCH)
        val brock = registerAndGetToken("brock")

        assertEquals(
            """200 {"pokeballs":$POKEBALLS,"berries":[],"cosmetics":[],"starterPack":2,""" +
                """"starterBatch":$GIVEN,"activeBerry":null}""",
            inventory(brock),
        )
        assertEquals(
            """200 {"pokeballs":$POKEBALLS,"berries":[],"cosmetics":[],"starterPack":0,""" +
                """"starterBatch":[],"activeBerry":null}""",
            inventory(brock),
        )
        assertEquals("""200 {"pokedollars":500,"shinyTokens":4}""", wallet(brock))
        assertEquals(
            "25 true, 25 true, 150 false",
            query(dataSource, "SELECT pokemon_id || ' ' || shiny FROM pokemon_copies WHERE user_id = 2 ORDER BY id"),
        )
    }

    @Test
    fun `a visitor gets the starting batch once, and importing does not give it again`() = withApi { dataSource ->
        changeStartingBatch(dataSource, BATCH)

        val first = postJson("/api/guest-wallet/inventory", "{}").jsonObject()
        val token = first.string("token")
        assertEquals(500, first["wallet"]!!.jsonObject.int("pokedollars"))
        assertEquals(4, first["wallet"]!!.jsonObject.int("shinyTokens"))
        val inventory = first["inventory"]!!.jsonObject
        assertEquals(Json.parseToJsonElement(POKEBALLS), inventory["pokeballs"])
        assertEquals(2, inventory.int("starterPack"))
        assertEquals(Json.parseToJsonElement(GIVEN), inventory["starterBatch"])
        // The Pokémon of the batch come sealed, for the browser to keep: the unique one once
        val given = first.copies()
        assertEquals(listOf(25, 25, 150), given.map { it.int("pokemonId") })
        assertEquals(listOf(true, true, false), given.map { it.bool("shiny") })
        assertEquals(listOf(5, 5, 70), given.map { it.int("level") })
        assertTrue(given.all { it.string("seal").isNotEmpty() })
        assertTrue(given.all { it.bool("fromAdmin") })
        assertTrue(given.all { it["stats"]!!.jsonObject.int("total") > 0 })
        val guest = """{"wallet":{"pokedollars":500,"shinyTokens":4},"inventory":{"pokeballs":$POKEBALLS,""" +
            """"berries":[],"cosmetics":[],"""
        val again = postJson("/api/guest-wallet/inventory", """{"token":"$token"}""").bodyAsText()
        assertEquals(
            guest + """"starterPack":0,"starterBatch":[],"activeBerry":null},"token":"<token>"}""",
            again.replace(Regex(""""token":"[^"]+""""), """"token":"<token>""""),
        )

        // An account that did not have it yet takes it with the wallet, and only once
        val brock = registerAndGetToken("brock")
        assertEquals(200, import(brock, token).status())
        assertEquals("""200 {"pokedollars":500,"shinyTokens":4}""", wallet(brock))
        assertEquals(
            """200 {"pokeballs":$POKEBALLS,"berries":[],"cosmetics":[],"starterPack":0,""" +
                """"starterBatch":[],"activeBerry":null}""",
            inventory(brock),
        )
    }

    @Test
    fun `importing into an account that got its batch takes the batch off`() = withApi { dataSource ->
        changeStartingBatch(dataSource, BATCH)
        val brock = registerAndGetToken("brock")
        inventory(brock)
        // A visitor who has spent some of the batch and earned more money and balls since
        val visitor = dev.pokegame.wallet.GuestWallet.empty().copy(
            money = Money(pokedollars = 700, shinyTokens = 1),
            items = mapOf("great-ball" to 1, "poke-ball" to 9),
            starterGiven = true,
        )

        import(brock, testGuestWallets.sign(visitor))

        assertEquals("""200 {"pokedollars":700,"shinyTokens":4}""", wallet(brock))
        assertEquals(
            "great-ball 3, poke-ball 9",
            query(dataSource, "SELECT item_id || ' ' || quantity FROM inventory_items WHERE user_id = 2 ORDER BY item_id"),
        )
    }

    @Test
    fun `an empty starting batch still counts as given`() = withApi { dataSource ->
        changeStartingBatch(dataSource, "[]")
        val brock = registerAndGetToken("brock")

        val empty = """"pokeballs":[],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null"""
        assertEquals("200 {$empty}", inventory(brock))
        assertEquals("true", query(dataSource, "SELECT starter_pack_given::text FROM users WHERE id = 2"))
        val guest = postJson("/api/guest-wallet/inventory", "{}").bodyAsText()
        assertEquals(true, testGuestWallets.read(valueOf("token", guest))?.starterGiven)
    }

    /** Signs up an admin, user 1, who sets the batch before anyone else does anything. */
    private suspend fun ApplicationTestBuilder.changeStartingBatch(dataSource: DataSource, resources: String) {
        val ash = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        val response = client.put("/api/admin/starting-batch") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"resources":$resources}""")
        }
        assertEquals(200, response.status.value)
    }

    private suspend fun ApplicationTestBuilder.inventory(token: String) =
        client.get("/api/inventory") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.wallet(token: String) =
        client.get("/api/wallet") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.import(token: String, guest: String) =
        postJson("/api/wallet/import", """{"token":"$guest"}""", token)

    private fun io.ktor.client.statement.HttpResponse.status() = status.value

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()
}
