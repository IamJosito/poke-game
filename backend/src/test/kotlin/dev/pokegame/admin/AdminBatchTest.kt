package dev.pokegame.admin

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals

class AdminBatchTest {
    private val clock = TestClock()

    @Test
    fun `the batch routes need a confirmed admin`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        promoteLocalAdmins(dataSource, "ash")
        val routes = listOf<suspend (String?) -> String>(
            { batch(it, 2, "give", """{"itemId":"poke-ball","quantity":1}""") },
            { batches(it) },
        )

        for (route in routes) {
            assertEquals("""401 {"error":"login required"}""", route(null))
            assertEquals("""403 {"error":"admin role required"}""", route(brock))
            assertEquals("""428 {"error":"confirm your password first"}""", route(ash))
        }
    }

    @Test
    fun `a mixed batch gives what fits, with one history line and one gift`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        exec(dataSource, "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (2, 'poke-ball', 995)")

        assertEquals(
            """200 {"resources":[{"itemId":"poke-ball","quantity":10,"applied":4},""" +
                """{"itemId":"iron","quantity":10,"applied":10},""" +
                """{"currency":"pokedollars","quantity":999999,"applied":999999},""" +
                """{"currency":"shinyTokens","quantity":999,"applied":999},""" +
                """{"pokemonId":4,"shiny":true,"level":5,"quantity":3,"applied":3},""" +
                """{"pokemonId":150,"shiny":false,"level":70,"quantity":10,"applied":1}]}""",
            batch(
                ash, 2, "give",
                """{"itemId":"poke-ball","quantity":10}""",
                """{"itemId":"iron","quantity":10}""",
                """{"currency":"pokedollars","quantity":999999}""",
                """{"currency":"shinyTokens","quantity":999}""",
                """{"pokemonId":4,"shiny":true,"level":5,"quantity":3}""",
                """{"pokemonId":150,"level":70,"quantity":10}""",
            ),
        )
        assertEquals(
            "4 true 5 1 0, 4 true 5 1 1, 4 true 5 1 2, 150 false 70 1 3",
            query(dataSource, "SELECT pokemon_id || ' ' || shiny || ' ' || level || ' ' || box_number || ' ' || box_slot FROM pokemon_copies ORDER BY id"),
        )
        assertEquals("""200 {"pokedollars":999999,"shinyTokens":999}""", client.get("/api/wallet") { bearerAuth(brock) }.describe())

        val resources = """[{"itemId":"poke-ball","quantity":4},{"itemId":"iron","quantity":10},""" +
            """{"currency":"pokedollars","quantity":999999},{"currency":"shinyTokens","quantity":999},""" +
            """{"pokemonId":4,"shiny":true,"level":5,"quantity":3},{"pokemonId":150,"shiny":false,"level":70,"quantity":1}]"""
        assertEquals("""GIFT {"resources":$resources}""", query(dataSource, "SELECT kind || ' ' || details FROM user_notices"))
        assertEquals(
            """BATCH_GIVEN {"resources":$resources}""",
            query(dataSource, "SELECT action || ' ' || details FROM admin_audit_log"),
        )

        // Nothing else fits: no line and no gift
        assertEquals(
            """200 {"resources":[{"currency":"shinyTokens","quantity":5,"applied":0},""" +
                """{"pokemonId":150,"shiny":true,"level":70,"quantity":1,"applied":0}]}""",
            batch(ash, 2, "give", """{"currency":"shinyTokens","quantity":5}""", """{"pokemonId":150,"shiny":true,"level":70,"quantity":1}"""),
        )
        assertEquals(1, count(dataSource, "SELECT count(*) FROM admin_audit_log"))
        assertEquals(1, count(dataSource, "SELECT count(*) FROM user_notices"))
    }

    @Test
    fun `a batch gives and takes items to hold, one of each`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")
        val lines = arrayOf("""{"itemId":"leftovers","quantity":1}""", """{"itemId":"oran-berry","quantity":3}""")
        fun applied(leftovers: Int, oran: Int) =
            """200 {"resources":[{"itemId":"leftovers","quantity":1,"applied":$leftovers},""" +
                """{"itemId":"oran-berry","quantity":3,"applied":$oran}]}"""

        assertEquals(applied(1, 3), batch(ash, 2, "give", *lines))
        assertEquals(applied(0, 3), batch(ash, 2, "give", *lines))
        assertEquals(applied(1, 3), batch(ash, 2, "remove", *lines))
        assertEquals(applied(0, 3), batch(ash, 2, "remove", *lines))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM held_items"))
    }

    @Test
    fun `removing takes what there is, shiny or not, and leaves protected copies`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")
        batch(
            ash, 2, "give",
            """{"itemId":"great-ball","quantity":5}""",
            """{"currency":"pokedollars","quantity":30}""",
            """{"pokemonId":25,"shiny":true,"level":5,"quantity":3}""",
            """{"pokemonId":25,"level":5,"quantity":3}""",
        )
        // The newest shiny one and the newest of the others
        exec(dataSource, "UPDATE pokemon_copies SET protected = true WHERE id IN (3, 6)")

        assertEquals(
            """200 {"resources":[{"itemId":"great-ball","quantity":10,"applied":5},""" +
                """{"currency":"pokedollars","quantity":100,"applied":30},""" +
                """{"pokemonId":25,"shiny":true,"quantity":10,"applied":2},""" +
                """{"pokemonId":1,"shiny":false,"quantity":1,"applied":0}]}""",
            batch(
                ash, 2, "remove",
                """{"itemId":"great-ball","quantity":10}""",
                """{"currency":"pokedollars","quantity":100}""",
                """{"pokemonId":25,"shiny":true,"level":99,"quantity":10}""",
                """{"pokemonId":1,"quantity":1}""",
            ),
        )
        assertEquals(
            "3 true, 4 false, 5 false, 6 false",
            query(dataSource, "SELECT id || ' ' || shiny FROM pokemon_copies ORDER BY id"),
        )
        // Only the gift of the first batch
        assertEquals(1, count(dataSource, "SELECT count(*) FROM user_notices"))
        assertEquals(1, count(dataSource, "SELECT count(*) FROM admin_audit_log WHERE action = 'BATCH_REMOVED'"))
    }

    @Test
    fun `a batch is checked whole before anything changes`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")
        val ball = """{"itemId":"poke-ball","quantity":1}"""
        val invalid = """400 {"error":"a resource or its quantity is not valid"}"""

        for (resource in listOf(
            """{"itemId":"potion","quantity":1}""",
            """{"itemId":"leftovers","quantity":2}""",
            """{"itemId":"poke-ball","quantity":0}""",
            """{"itemId":"poke-ball","quantity":1000}""",
            """{"currency":"gold","quantity":1}""",
            """{"currency":"shinyTokens","quantity":1000}""",
            """{"currency":"pokedollars","quantity":1000000}""",
            """{"pokemonId":999999,"level":5,"quantity":1}""",
            """{"pokemonId":1,"level":5,"quantity":1000}""",
            """{"quantity":1}""",
            """{"pokemonId":1,"quantity":1}""",
            """{"pokemonId":1,"level":1,"quantity":1}""",
            """{"pokemonId":1,"level":101,"quantity":1}""",
            """{"itemId":"poke-ball","pokemonId":1,"quantity":1}""",
        )) {
            assertEquals(invalid, batch(ash, 2, "give", ball, resource), resource)
        }
        val size = """400 {"error":"a batch has 1 to 500 resources"}"""
        assertEquals(size, batch(ash, 2, "give"))
        assertEquals(size, batch(ash, 2, "give", *Array(501) { ball }))
        assertEquals("""400 {"error":"a resource comes twice"}""", batch(ash, 2, "give", ball, """{"itemId":"poke-ball","quantity":2}"""))
        assertEquals(
            """400 {"error":"a batch has at most 2000 Pokémon"}""",
            batch(ash, 2, "give", *Array(3) { """{"pokemonId":${it + 1},"level":5,"quantity":999}""" }),
        )
        assertEquals("""400 {"error":"operation must be give or remove"}""", batch(ash, 2, "steal", ball))
        assertEquals("""404 {"error":"user not found"}""", batch(ash, 99, "give", ball))

        registerAndGetToken("oak")
        promoteLocalAdmins(dataSource, "ash, oak")
        assertEquals(
            """409 {"error":"another admin cannot be changed","code":"TARGET_IS_ADMIN"}""",
            batch(ash, 3, "give", ball),
        )
        assertEquals(0, count(dataSource, "SELECT count(*) FROM admin_audit_log"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM inventory_items"))
    }

    @Test
    fun `the last batch of each account is listed, the newest first`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")
        val ball = """{"itemId":"poke-ball","quantity":2}"""
        assertEquals("""200 {"batches":[]}""", batches(ash))

        batch(ash, 2, "give", ball)
        clock.advance(Duration.ofMinutes(1))
        batch(ash, 1, "give", ball, """{"currency":"shinyTokens","quantity":1}""")
        clock.advance(Duration.ofMinutes(1))
        batch(ash, 2, "remove", ball)

        assertEquals(
            """200 {"batches":[{"targetId":2,"targetName":"brock","operation":"remove","resourceCount":1,"createdAt":"<date>"},""" +
                """{"targetId":1,"targetName":"ash","operation":"give","resourceCount":2,"createdAt":"<date>"}]}""",
            batches(ash),
        )
    }

    private suspend fun ApplicationTestBuilder.adminToken(dataSource: DataSource): String {
        val token = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token)
        return token
    }

    private suspend fun ApplicationTestBuilder.batch(token: String?, id: Long, operation: String, vararg resources: String) =
        postJson(
            "/api/admin/users/$id/batch",
            """{"operation":"$operation","resources":[${resources.joinToString(",")}]}""",
            token,
        ).describe()

    private suspend fun ApplicationTestBuilder.batches(token: String?) =
        client.get("/api/admin/batches") { token?.let { bearerAuth(it) } }.describe()

    private fun exec(dataSource: DataSource, sql: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()

    private fun count(dataSource: DataSource, sql: String): Int = query(dataSource, sql).toInt()
}
