package dev.pokegame.captures

import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.promoteLocalAdmins
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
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

/** What can and cannot be done with a copy that works on the farm. */
class WorkingCopiesTest {
    private val cannotRelease = """409 {"error":"A Pokémon working on the farm cannot be released"}"""
    private val cannotMove = """409 {"error":"A Pokémon working on the farm cannot be moved"}"""

    @Test
    fun `the list says which copies work`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 1))
        hire(ash, 2)

        assertEquals("1@1:0 2@1:1w", places(ash))
    }

    @Test
    fun `a working copy is not released, alone or with others`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 25, 1))
        hire(ash, 2)

        assertEquals(cannotRelease, client.delete("/api/captures/copies/2") { bearerAuth(ash) }.describe())
        assertEquals(cannotRelease, post(ash, "/api/captures/copies/release", """{"copyIds":[1,2,3]}"""))
        assertEquals("1@1:0 2@1:1w 3@1:2", places(ash))

        // A protected copy is told first
        client.put("/api/captures/copies/2/protected") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"protected":true}""")
        }
        val protected = """409 {"error":"A protected copy cannot be released"}"""
        assertEquals(protected, client.delete("/api/captures/copies/2") { bearerAuth(ash) }.describe())
        assertEquals(protected, post(ash, "/api/captures/copies/release", """{"copyIds":[1,2]}"""))
    }

    @Test
    fun `releasing a species skips the working copies`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 25, 25))
        hire(ash, 3)

        assertEquals("""200 {"pokemonId":25,"quantity":2}""", releaseSpecies(ash, 25))
        assertEquals("1@1:0 3@1:2w", places(ash))
        assertEquals("""200 {"pokemonId":25,"quantity":1}""", releaseSpecies(ash, 25))
        assertEquals(cannotRelease, releaseSpecies(ash, 25))
        assertEquals("3@1:2w", places(ash))
    }

    @Test
    fun `a working copy is neither moved nor swapped`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 1, 7))
        hire(ash, 2)

        assertEquals(cannotMove, move(ash, 2, 1, 5))
        assertEquals(cannotMove, move(ash, 1, 1, 1))
        assertEquals(cannotMove, post(ash, "/api/captures/copies/move", """{"copyIds":[1,2],"box":1,"slot":10}"""))
        assertEquals("1@1:0 2@1:1w 3@1:2", places(ash))

        // Staying where it is changes nothing, and the others still move around it
        assertTrue(move(ash, 2, 1, 1).startsWith("200 "))
        assertTrue(post(ash, "/api/captures/copies/move", """{"copyIds":[1,3],"box":1,"slot":0}""").startsWith("200 "))
        assertEquals("1@1:0 2@1:1w 3@1:2", places(ash))
    }

    @Test
    fun `sorting a box fills the slots around the working copies`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 7, 4, 1))
        hire(ash, 2)

        assertTrue(post(ash, "/api/captures/copies/sort", """{"box":1}""").startsWith("200 "))

        assertEquals("4@1:0 2@1:1w 3@1:2 1@1:3", places(ash))
    }

    @Test
    fun `sorting every box keeps the working copies in their box`() = withApi {
        val ash = registerAndGetToken("ash")
        // Thirty copies fill the first Box and the last one goes to the second
        import(ash, List(30) { 25 } + 1)
        move(ash, 31, 2, 3)
        hire(ash, 31)
        hire(ash, 1)

        assertTrue(post(ash, "/api/captures/copies/sort", "{}").startsWith("200 "))

        val places = places(ash).split(" ")
        assertEquals("1@1:0w", places.first())
        assertEquals("31@2:3w", places.last())
        assertEquals(31, places.size)
    }

    @Test
    fun `an admin reset sends every worker home and slows the trees`() = withApi { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        import(brock, listOf(150))
        hire(brock, 1)

        assertEquals("204", client.post("/api/admin/users/2/reset") { bearerAuth(ash) }.describe())

        val farm = client.get("/api/idle/farm") { bearerAuth(brock) }.bodyAsText()
        assertTrue(""""workers":[],"secondsPerTree":2700""" in farm, farm)
        val left = Regex(""""secondsLeft":(\d+)""").findAll(farm).map { it.groupValues[1].toInt() }.toList()
        assertTrue(left.all { it in 2600..2700 }, farm)
    }

    private suspend fun ApplicationTestBuilder.adminToken(dataSource: DataSource): String {
        val token = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token)
        return token
    }

    private suspend fun ApplicationTestBuilder.import(token: String, pokemonIds: List<Int>) {
        post(token, "/api/captures/import", """{"pokemonIds":$pokemonIds}""")
    }

    private suspend fun ApplicationTestBuilder.hire(token: String, copyId: Long) {
        val response = post(token, "/api/idle/farm/workers", """{"copyIds":[$copyId]}""")
        assertTrue(response.startsWith("200 "), response)
    }

    private suspend fun ApplicationTestBuilder.post(token: String, path: String, body: String) =
        postJson(path, body, token).describe()

    private suspend fun ApplicationTestBuilder.releaseSpecies(token: String, pokemonId: Int) =
        client.delete("/api/captures/$pokemonId") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.move(token: String, copyId: Long, box: Int, slot: Int) =
        client.put("/api/captures/copies/$copyId/position") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"box":$box,"slot":$slot}""")
        }.describe()

    /** Every copy as `id@box:slot`, with a `w` when it works. */
    private suspend fun ApplicationTestBuilder.places(token: String): String {
        val copies = client.get("/api/captures/copies") { bearerAuth(token) }.bodyAsText()
        val pattern = Regex(""""id":(\d+),[^}]*?"box":(\d+),"slot":(\d+),[^}]*?"working":(true|false)""")
        return pattern.findAll(copies).joinToString(" ") {
            val (id, box, slot, working) = it.destructured
            "$id@$box:$slot" + if (working == "true") "w" else ""
        }
    }
}
