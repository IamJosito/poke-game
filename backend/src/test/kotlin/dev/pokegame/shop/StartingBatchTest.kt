package dev.pokegame.shop

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.serialization.json.Json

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
    fun `an empty starting batch still counts as given`() = withApi { dataSource ->
        changeStartingBatch(dataSource, "[]")
        val brock = registerAndGetToken("brock")

        val empty = """"pokeballs":[],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null"""
        assertEquals("200 {$empty}", inventory(brock))
        assertEquals("true", query(dataSource, "SELECT starter_pack_given::text FROM users WHERE id = 2"))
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

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()
}
