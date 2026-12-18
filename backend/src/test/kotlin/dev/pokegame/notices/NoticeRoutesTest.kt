package dev.pokegame.notices

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.prepareGet
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.utils.io.ByteReadChannel
import io.ktor.utils.io.readUTF8Line
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds

class NoticeRoutesTest {
    private val clock = TestClock()

    @Test
    fun `the notice routes need a session but not an admin`() = withApi(clock) {
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/notices").status)
        assertEquals(HttpStatusCode.Unauthorized, postJson("/api/notices/read", """{"ids":[1]}""").status)
        val stream = client.get("/api/notices/stream")
        assertEquals(HttpStatusCode.Unauthorized, stream.status)
        assertEquals("""{"error":"login required"}""", stream.bodyAsText())
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/notices/stream") { bearerAuth("nope") }.status)

        val brock = registerAndGetToken("brock")
        assertEquals(emptyList(), notices(brock))
        assertEquals(HttpStatusCode.NoContent, postJson("/api/notices/read", """{"ids":[]}""", brock).status)
    }

    @Test
    fun `gifts make a notice with what was really given`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        exec(dataSource, "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (2, 'poke-ball', 996)")

        assertEquals(HttpStatusCode.OK, items(ash, 2, "poke-ball", 200, "give").status)
        // Nothing fits any more, or it is taken: no notice
        assertEquals(HttpStatusCode.OK, items(ash, 2, "poke-ball", 5, "give").status)
        assertEquals(HttpStatusCode.OK, items(ash, 2, "poke-ball", 5, "remove").status)
        assertEquals(HttpStatusCode.OK, money(ash, 2, "pokedollars", 1500, "give").status)
        assertEquals(HttpStatusCode.OK, money(ash, 2, "shinyTokens", 2, "give").status)
        assertEquals(HttpStatusCode.OK, money(ash, 2, "pokedollars", 10, "remove").status)
        assertEquals(HttpStatusCode.Created, pokemon(ash, 2, 25, true).status)
        assertEquals(HttpStatusCode.NoContent, role(ash, 2, "TESTER").status)

        val list = notices(brock)
        assertEquals(4, list.size)
        assertEquals(listOf("GIFT", "GIFT", "GIFT", "GIFT"), list.map { it.string("kind") })
        assertTrue(list.zipWithNext().all { (a, b) -> a.long("id") < b.long("id") }, "oldest first")
        assertEquals(clock.instant().toString(), list[0].string("createdAt"))

        assertEquals(setOf("id", "createdAt", "kind", "itemId", "quantity"), list[0].keys)
        assertEquals("poke-ball", list[0].string("itemId"))
        assertEquals(3, list[0].long("quantity"))

        assertEquals(setOf("id", "createdAt", "kind", "currency", "quantity"), list[1].keys)
        assertEquals("pokedollars", list[1].string("currency"))
        assertEquals(1500, list[1].long("quantity"))
        assertEquals("shinyTokens", list[2].string("currency"))
        assertEquals(2, list[2].long("quantity"))

        assertEquals(setOf("id", "createdAt", "kind", "pokemonId", "shiny"), list[3].keys)
        assertEquals(25, list[3].long("pokemonId"))
        assertEquals(true, list[3].getValue("shiny").jsonPrimitive.boolean)
    }

    @Test
    fun `what an admin does to their own account makes no notice`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)

        assertEquals(HttpStatusCode.OK, items(ash, 1, "poke-ball", 5, "give").status)
        assertEquals(HttpStatusCode.OK, money(ash, 1, "pokedollars", 5, "give").status)
        assertEquals(HttpStatusCode.Created, pokemon(ash, 1, 1, false).status)
        assertEquals(HttpStatusCode.NoContent, post(ash, "/api/admin/users/1/reset").status)
        assertEquals(HttpStatusCode.NoContent, post(ash, "/api/admin/me/unlock-all").status)
        assertEquals(HttpStatusCode.NoContent, post(ash, "/api/admin/me/lock-all").status)

        assertEquals(emptyList(), notices(ash))
        assertEquals("0", query(dataSource, "SELECT count(*) FROM user_notices"))
    }

    @Test
    fun `reading marks only the own notices`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        val misty = registerAndGetToken("misty")
        items(ash, 2, "poke-ball", 1, "give")
        items(ash, 2, "great-ball", 1, "give")
        items(ash, 3, "poke-ball", 1, "give")
        val brockIds = notices(brock).map { it.long("id") }
        val mistyId = notices(misty).single().long("id")

        val read = postJson("/api/notices/read", """{"ids":[${brockIds[0]},$mistyId,999]}""", brock)

        assertEquals(HttpStatusCode.NoContent, read.status)
        assertEquals(listOf(brockIds[1]), notices(brock).map { it.long("id") })
        assertEquals(listOf(mistyId), notices(misty).map { it.long("id") })
    }

    @Test
    fun `reading needs a list of ids`() = withApi(clock) {
        val brock = registerAndGetToken("brock")

        assertEquals(HttpStatusCode.BadRequest, postJson("/api/notices/read", """{"ids":"all"}""", brock).status)
        assertEquals(HttpStatusCode.BadRequest, postJson("/api/notices/read", """{}""", brock).status)
        assertEquals(HttpStatusCode.BadRequest, postJson("/api/notices/read", "not json", brock).status)
        val tooMany = (1..MAX_READ_IDS + 1).joinToString(",")
        val answer = postJson("/api/notices/read", """{"ids":[$tooMany]}""", brock)
        assertEquals(HttpStatusCode.BadRequest, answer.status)
        assertEquals("""{"error":"at most $MAX_READ_IDS ids at once"}""", answer.bodyAsText())
    }

    @Test
    fun `a reset makes a notice and discards the gifts not read`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        items(ash, 2, "poke-ball", 1, "give")
        money(ash, 2, "pokedollars", 100, "give")

        assertEquals(HttpStatusCode.NoContent, post(ash, "/api/admin/users/2/reset").status)

        val list = notices(brock)
        assertEquals(1, list.size)
        assertEquals("RESET", list[0].string("kind"))
        assertEquals(setOf("id", "createdAt", "kind"), list[0].keys)
        assertEquals("2", query(dataSource, "SELECT count(*) FROM user_notices WHERE kind = 'GIFT' AND read_at IS NOT NULL"))
    }

    @Test
    fun `the stream tells about new notices and ends when the session logs out`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")

        client.prepareGet("/api/notices/stream") { bearerAuth(brock) }.execute { response ->
            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals(ContentType.Text.EventStream, response.contentType()?.withoutParameters())
            assertEquals("no-cache", response.headers[HttpHeaders.CacheControl])
            assertEquals("no", response.headers["X-Accel-Buffering"])
            val body = response.bodyAsChannel()
            withTimeout(10.seconds) {
                assertEquals(listOf(": ping", ""), body.lines(2))

                items(ash, 2, "poke-ball", 1, "give")
                assertEquals(listOf("event: notice", "data: {}", ""), body.lines(3))

                // The admin's own gifts and removals send nothing; the next line is the reset
                items(ash, 1, "poke-ball", 1, "give")
                items(ash, 2, "poke-ball", 1, "remove")
                post(ash, "/api/admin/users/2/reset")
                assertEquals(listOf("event: notice", "data: {}", ""), body.lines(3))

                assertEquals(HttpStatusCode.NoContent, post(brock, "/api/auth/logout").status)
                assertNull(body.readUTF8Line())
            }
        }
    }

    @Test
    fun `the stream ends when the session expires`() = withApi(clock) { dataSource ->
        val brock = registerAndGetToken("brock")
        exec(dataSource, "UPDATE sessions SET expires_at = now() + INTERVAL '1 second'")

        client.prepareGet("/api/notices/stream") { bearerAuth(brock) }.execute { response ->
            assertEquals(HttpStatusCode.OK, response.status)
            val body = response.bodyAsChannel()
            withTimeout(10.seconds) {
                assertEquals(listOf(": ping", ""), body.lines(2))
                assertNull(body.readUTF8Line())
            }
        }
    }

    private suspend fun ByteReadChannel.lines(count: Int) = List(count) { readUTF8Line() }

    private suspend fun ApplicationTestBuilder.adminToken(dataSource: DataSource): String {
        val token = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token)
        return token
    }

    private suspend fun ApplicationTestBuilder.notices(token: String): List<JsonObject> {
        val response = client.get("/api/notices") { bearerAuth(token) }
        assertEquals(HttpStatusCode.OK, response.status)
        return Json.parseToJsonElement(response.bodyAsText()).jsonObject.getValue("notices").jsonArray.map { it.jsonObject }
    }

    private suspend fun ApplicationTestBuilder.items(token: String, id: Long, item: String, quantity: Int, operation: String) =
        postJson("/api/admin/users/$id/items", """{"itemId":"$item","quantity":$quantity,"operation":"$operation"}""", token)

    private suspend fun ApplicationTestBuilder.money(token: String, id: Long, currency: String, quantity: Long, operation: String) =
        postJson("/api/admin/users/$id/money", """{"currency":"$currency","quantity":$quantity,"operation":"$operation"}""", token)

    private suspend fun ApplicationTestBuilder.pokemon(token: String, id: Long, pokemonId: Int, shiny: Boolean) =
        postJson("/api/admin/users/$id/pokemon", """{"pokemonId":$pokemonId,"shiny":$shiny,"level":5}""", token)

    private suspend fun ApplicationTestBuilder.role(token: String, id: Long, role: String): HttpResponse =
        client.put("/api/admin/users/$id/role") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody("""{"role":"$role"}""")
        }

    private suspend fun ApplicationTestBuilder.post(token: String, path: String) =
        client.post(path) { bearerAuth(token) }

    private fun JsonObject.string(key: String) = getValue(key).jsonPrimitive.content

    private fun JsonObject.long(key: String) = getValue(key).jsonPrimitive.long

    private fun exec(dataSource: DataSource, sql: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use { if (it.next()) it.getString(1) else "" }
    }
}
