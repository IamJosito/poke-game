package dev.pokegame.admin

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.jsonObject
import dev.pokegame.support.string
import kotlinx.serialization.json.JsonObject
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals

private const val BALLS = """[{"itemId":"poke-ball","quantity":10}]"""
private const val DEFAULT_LIMIT = """"limit":{"uses":5,"reset":"DAILY"},"expired":false"""

class BatchSetRoutesTest {
    private val clock = TestClock()
    private val image = byteArrayOf(1, 2, 3)

    /** The paths asked for, to check each sprite is downloaded once. */
    private val downloads = mutableListOf<String>()

    private val sprites = IconDownloader { path ->
        downloads += path
        when {
            "missing" in path -> throw IconUnavailableException("404")
            "empty" in path -> ByteArray(0)
            "huge" in path -> ByteArray(MAX_ICON_BYTES + 1)
            else -> image
        }
    }

    @Test
    fun `the set and starting batch routes need a confirmed admin`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        promoteLocalAdmins(dataSource, "ash")
        val routes = listOf<suspend (String?) -> String>(
            { get("/api/admin/sets", it) },
            { send("/api/admin/sets", set("Balls"), it) },
            { put("/api/admin/sets/1", set("Balls"), it) },
            { delete("/api/admin/sets/1", it) },
            { send("/api/admin/sets/1/apply", "", it) },
            { get("/api/admin/starting-batch", it) },
            { put("/api/admin/starting-batch", """{"resources":[]}""", it) },
        )

        for (route in routes) {
            assertEquals("""401 {"error":"login required"}""", route(null))
            assertEquals("""403 {"error":"admin role required"}""", route(brock))
            assertEquals("""428 {"error":"confirm your password first"}""", route(ash))
        }
    }

    @Test
    fun `sets are created, listed, changed and deleted`() = withApi(clock, icons = sprites) { dataSource ->
        val ash = adminToken(dataSource)
        assertEquals("""200 {"sets":[]}""", get("/api/admin/sets", ash))

        val balls = """{"id":1,"name":"Balls","icon":"game:assets/items/ball.png",""" +
            """"iconUrl":"assets/items/ball.png","resources":$BALLS,$DEFAULT_LIMIT}"""
        assertEquals(
            "201 $balls",
            send("/api/admin/sets", set("  Balls ", "game:assets/items/ball.png"), ash),
        )
        val resources = """[{"currency":"shinyTokens","quantity":2},{"pokemonId":25,"shiny":true,"level":5,"quantity":1}]"""
        val icon = "sprites:sprites/items/nugget.png"
        val rich = """{"id":2,"name":"Rich","icon":"$icon","iconUrl":"/api/set-icons/1",""" +
            """"resources":$resources,$DEFAULT_LIMIT}"""
        assertEquals("201 $rich", send("/api/admin/sets", set("Rich", icon, resources), ash))
        assertEquals("""200 {"sets":[$balls,$rich]}""", get("/api/admin/sets", ash))

        val changed = """{"id":1,"name":"Gold","icon":"$icon","iconUrl":"/api/set-icons/1","resources":$BALLS,$DEFAULT_LIMIT}"""
        assertEquals("200 $changed", put("/api/admin/sets/1", set("Gold", icon), ash))
        // The sprite was already here
        assertEquals(listOf("sprites/items/nugget.png"), downloads)

        assertEquals("204", delete("/api/admin/sets/1", ash))
        assertEquals("""200 {"sets":[$rich]}""", get("/api/admin/sets", ash))

        val notFound = """404 {"error":"set not found","code":"SET_NOT_FOUND"}"""
        for (id in listOf("1", "99", "abc")) {
            assertEquals(notFound, put("/api/admin/sets/$id", set("Gold"), ash), id)
            assertEquals(notFound, delete("/api/admin/sets/$id", ash), id)
            assertEquals(notFound, send("/api/admin/sets/$id/apply", "", ash), id)
        }
    }

    @Test
    fun `a set is checked before it is saved`() = withApi(clock, icons = sprites) { dataSource ->
        val ash = adminToken(dataSource)
        val name = """400 {"error":"name must have 1 to 40 characters","code":"EMPTY_NAME"}"""
        assertEquals(name, send("/api/admin/sets", set("   "), ash))
        assertEquals(name, send("/api/admin/sets", set("a".repeat(41)), ash))

        fun invalid(message: String) = """400 {"error":"$message","code":"INVALID_RESOURCE"}"""
        assertEquals(
            invalid("a batch has 1 to 500 resources"),
            send("/api/admin/sets", set("Empty", resources = "[]"), ash),
        )
        assertEquals(
            invalid("a resource or its quantity is not valid"),
            send("/api/admin/sets", set("Bad", resources = """[{"itemId":"potion","quantity":1}]"""), ash),
        )
        assertEquals(
            invalid("a resource or its quantity is not valid"),
            send("/api/admin/sets", set("NoLevel", resources = """[{"pokemonId":1,"quantity":1}]"""), ash),
        )
        assertEquals(
            invalid("a resource or its quantity is not valid"),
            send("/api/admin/sets", set("HighLevel", resources = """[{"pokemonId":1,"level":101,"quantity":1}]"""), ash),
        )
        assertEquals(
            invalid("a resource comes twice"),
            send("/api/admin/sets", set("Twice", resources = BALLS.dropLast(1) + "," + BALLS.drop(1)), ash),
        )

        val icon = """400 {"error":"icon must be game: or sprites: followed by the path of a png, gif or svg",""" +
            """"code":"INVALID_ICON"}"""
        for (path in listOf(
            "items/ball.png",
            "game:",
            "game:https://example.com/a.png",
            "game://example.com/a.png",
            "game:assets/../a.png",
            "sprites:/sprites/a.png",
            "sprites:sprites/../a.png",
            "sprites:sprites/.hidden.png",
            "sprites:sprites/a.jpg",
            "sprites:sprites/a.png?x=1",
            "sprites:" + "a".repeat(200) + ".png",
        )) {
            assertEquals(icon, send("/api/admin/sets", set("Icon", path), ash), path)
        }
        assertEquals(emptyList(), downloads)

        val unavailable = """502 {"error":"the icon could not be downloaded","code":"ICON_UNAVAILABLE"}"""
        assertEquals(unavailable, send("/api/admin/sets", set("Gone", "sprites:missing.png"), ash))
        assertEquals(unavailable, send("/api/admin/sets", set("Gone", "sprites:empty.png"), ash))
        assertEquals(
            """400 {"error":"an icon has at most 500 KB","code":"INVALID_ICON"}""",
            send("/api/admin/sets", set("Big", "sprites:huge.png"), ash),
        )
        assertEquals("""200 {"sets":[]}""", get("/api/admin/sets", ash))
    }

    @Test
    fun `the copy of a sprite is served to anyone, unable to run anything`() =
        withApi(clock, icons = sprites) { dataSource ->
            val ash = adminToken(dataSource)
            val types = listOf("png" to "image/png", "gif" to "image/gif", "svg" to "image/svg+xml")
            types.forEachIndexed { index, (extension, type) ->
                send("/api/admin/sets", set(extension, "sprites:sprites/a.$extension"), ash)

                val response = client.get("/api/set-icons/${index + 1}")

                assertEquals(200, response.status.value)
                assertEquals(type, response.headers[HttpHeaders.ContentType])
                assertEquals("nosniff", response.headers["X-Content-Type-Options"])
                assertEquals("sandbox", response.headers["Content-Security-Policy"])
                assertContentEquals(image, response.readRawBytes())
            }
            assertEquals("""404 {"error":"icon not found"}""", client.get("/api/set-icons/9").describe())
            assertEquals("""404 {"error":"icon not found"}""", client.get("/api/set-icons/abc").describe())
        }

    @Test
    fun `applying a set gives it to the own account, and editing it gives nothing`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val resources = """[{"itemId":"great-ball","quantity":5},{"currency":"pokedollars","quantity":30},""" +
            """{"pokemonId":150,"shiny":false,"level":70,"quantity":2}]"""
        send("/api/admin/sets", set("Mix", resources = resources), ash)

        assertEquals(
            """200 {"resources":[{"itemId":"great-ball","quantity":5,"applied":5},""" +
                """{"currency":"pokedollars","quantity":30,"applied":30},""" +
                """{"pokemonId":150,"shiny":false,"level":70,"quantity":2,"applied":1}]}""",
            send("/api/admin/sets/1/apply", "", ash),
        )
        put("/api/admin/sets/1", set("Mix", resources = BALLS), ash)

        assertEquals("great-ball 5", query(dataSource, "SELECT item_id || ' ' || quantity FROM inventory_items"))
        assertEquals("30", query(dataSource, "SELECT pokedollars FROM wallets"))
        assertEquals("150", query(dataSource, "SELECT pokemon_id FROM pokemon_copies"))
        assertEquals("BATCH_GIVEN", query(dataSource, "SELECT action FROM admin_audit_log"))
    }

    @Test
    fun `the starting batch begins as ten balls and can be changed`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        assertEquals("""200 {"resources":$BALLS}""", get("/api/admin/starting-batch", ash))

        val resources = """[{"itemId":"iron","quantity":3},{"pokemonId":1,"shiny":false,"level":5,"quantity":100}]"""
        assertEquals("""200 {"resources":$resources}""", starting(ash, resources))
        assertEquals("""200 {"resources":$resources}""", get("/api/admin/starting-batch", ash))
        assertEquals("""200 {"resources":[]}""", starting(ash, "[]"))

        assertEquals(
            """400 {"error":"a batch has at most 100 Pokémon","code":"INVALID_RESOURCE"}""",
            starting(ash, """[{"pokemonId":1,"level":5,"quantity":101}]"""),
        )
        val many = (1..501).joinToString(",", "[", "]") { BALLS.drop(1).dropLast(1) }
        assertEquals(
            """400 {"error":"a batch has 0 to 500 resources","code":"INVALID_RESOURCE"}""",
            starting(ash, many),
        )
        assertEquals("""200 {"resources":[]}""", get("/api/admin/starting-batch", ash))
    }

    @Test
    fun `the items to hold of the starting batch wait for a visitor to have an account`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        starting(ash, """[{"itemId":"leftovers","quantity":1},{"itemId":"iron","quantity":3}]""")

        val visitor = postJson("/api/guest-wallet/inventory", "{}").jsonObject()
        val inventory = visitor["inventory"] as JsonObject
        assertEquals("""[{"itemId":"iron","quantity":3}]""", inventory["starterBatch"].toString())

        val brock = registerAndGetToken("brock")
        postJson("/api/wallet/import", """{"token":"${visitor.string("token")}"}""", brock)
        assertEquals(
            """200 {"items":[{"id":"leftovers","quantity":1,"copyIds":[]}]}""",
            client.get("/api/held-items") { bearerAuth(brock) }.describe(),
        )
        assertEquals("iron 3", query(dataSource, "SELECT item_id || ' ' || quantity FROM inventory_items WHERE user_id = 2"))
    }

    private suspend fun ApplicationTestBuilder.adminToken(dataSource: DataSource): String {
        val token = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token)
        return token
    }

    private fun set(name: String, icon: String = "game:assets/a.png", resources: String = BALLS) =
        """{"name":"$name","icon":"$icon","resources":$resources}"""

    private suspend fun ApplicationTestBuilder.starting(token: String, resources: String) =
        put("/api/admin/starting-batch", """{"resources":$resources}""", token)

    private suspend fun ApplicationTestBuilder.get(path: String, token: String?) =
        client.get(path) { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.send(path: String, body: String, token: String?) =
        postJson(path, body, token).describe()

    private suspend fun ApplicationTestBuilder.put(path: String, body: String, token: String?) =
        client.put(path) {
            contentType(ContentType.Application.Json)
            token?.let { bearerAuth(it) }
            setBody(body)
        }.describe()

    private suspend fun ApplicationTestBuilder.delete(path: String, token: String?) =
        client.delete(path) { token?.let { bearerAuth(it) } }.describe()

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()
}
