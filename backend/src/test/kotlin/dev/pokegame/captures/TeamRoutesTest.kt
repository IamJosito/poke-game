package dev.pokegame.captures

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.importBody
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.testGuestWallets
import dev.pokegame.support.withApi
import dev.pokegame.wallet.SealedCopy
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.Instant
import java.util.concurrent.atomic.AtomicLong
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** The team of up to six copies and the nicknames. */
class TeamRoutesTest {
    private val notFound = """404 {"error":"That copy does not exist"}"""
    private val noRoom = """409 {"error":"There is no room in the Boxes for the Pokémon leaving the team"}"""

    @Test
    fun `the team is listed first in its order and frees its slots`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 1, 4, 7))

        assertTrue(team(ash, "[3,1]").startsWith("200 "))
        assertEquals("3=T0 1=T1 2=1:1 4=1:3", places(ash))

        // Reordered, and a capture takes a freed slot
        team(ash, "[1,3]")
        import(ash, listOf(150))
        assertEquals("1=T0 3=T1 5=1:0 2=1:1 4=1:3", places(ash))
    }

    @Test
    fun `without a destination the copies leaving take the slots of those joining, or the first free`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 1, 4, 7))
        team(ash, "[1]")

        // A swap
        team(ash, "[4]")
        assertEquals("4=T0 2=1:1 3=1:2 1=1:3", places(ash))

        team(ash, "[]")
        assertEquals("4=1:0 2=1:1 3=1:2 1=1:3", places(ash))
    }

    @Test
    fun `the copies leaving go to the destination or the first free slot of its box`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 1, 4, 7))
        team(ash, "[1,2,3]")

        team(ash, "[2,3]", """{"box":2,"slot":5}""")
        assertEquals("2=T0 3=T1 4=1:3 1=2:5", places(ash))

        // Taken: the first free slot of that Box
        team(ash, "[3]", """{"box":1,"slot":3}""")
        assertEquals("3=T0 2=1:0 4=1:3 1=2:5", places(ash))

        // Freed by the same change
        team(ash, "[4]", """{"box":1,"slot":3}""")
        assertEquals("4=T0 2=1:0 3=1:3 1=2:5", places(ash))

        team(ash, "[2,3]")
        team(ash, "[]", """{"box":3,"slot":29}""")
        assertEquals("4=1:0 1=2:5 3=3:0 2=3:29", places(ash))
    }

    @Test
    fun `the team is checked before anything changes`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        import(ash, List(7) { 25 })
        import(misty, listOf(4))
        val count = """400 {"error":"copyIds must be at most 6 different positive integers"}"""
        val range = """400 {"error":"box must be between 1 and 40 and slot between 0 and 29"}"""

        assertEquals(count, team(ash, "[1,2,3,4,5,6,7]"))
        assertEquals(count, team(ash, "[1,1]"))
        assertEquals(count, team(ash, "[0]"))
        assertEquals(range, team(ash, "[1]", """{"box":41,"slot":0}"""))
        assertEquals(range, team(ash, "[1]", """{"box":0,"slot":0}"""))
        assertEquals(range, team(ash, "[1]", """{"box":1,"slot":30}"""))
        assertEquals(notFound, team(ash, "[1,8]"))
        assertEquals(notFound, team(ash, "[99]"))
        assertEquals("""401 {"error":"login required"}""", team("not-a-token", "[]"))
        assertTrue(places(ash).startsWith("1=1:0 2=1:1"))
    }

    @Test
    fun `a working copy does not join and a copy of the team does not work`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 1))
        assertTrue(hire(ash, 1).startsWith("200 "))

        assertEquals("""409 {"error":"A Pokémon working on the farm cannot join the team"}""", team(ash, "[2,1]"))
        assertEquals("1=1:0 2=1:1", places(ash))

        team(ash, "[2]")
        assertEquals("""409 {"error":"A Pokémon of the team cannot work on the farm"}""", hire(ash, 2))
    }

    @Test
    fun `the box routes leave the team alone`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(150, 25, 7, 1))
        team(ash, "[1]")

        assertEquals(notFound, put(ash, "/api/captures/copies/1/position", """{"box":1,"slot":9}"""))
        assertEquals(notFound, postJson("/api/captures/copies/move", """{"copyIds":[1,2],"box":2,"slot":0}""", ash).describe())

        postJson("/api/captures/copies/sort", "{}", ash)
        assertEquals("1=T0 4=1:0 3=1:1 2=1:2", places(ash))
        postJson("/api/captures/copies/sort", """{"box":1}""", ash)
        assertEquals("1=T0 4=1:0 3=1:1 2=1:2", places(ash))
    }

    @Test
    fun `releasing from the team closes the gap`() = withApi {
        val ash = registerAndGetToken("ash")
        import(ash, listOf(25, 1, 4, 7))
        team(ash, "[1,2,3,4]")

        client.delete("/api/captures/copies/1") { bearerAuth(ash) }
        assertEquals("2=T0 3=T1 4=T2", places(ash))
        postJson("/api/captures/copies/release", """{"copyIds":[3]}""", ash)
        assertEquals("2=T0 4=T1", places(ash))
    }

    @Test
    fun `an admin removing copies closes the gap of the team`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        val brock = registerAndGetToken("brock")
        import(brock, listOf(25, 1, 25, 4))
        team(brock, "[3,2,1]")

        val removed = postJson(
            "/api/admin/users/2/batch",
            """{"operation":"remove","resources":[{"pokemonId":25,"quantity":1}]}""",
            ash,
        ).describe()

        assertTrue(removed.startsWith("200 "), removed)
        assertEquals("2=T0 1=T1 4=1:3", places(brock))
    }

    @Test
    fun `with every box full a copy only leaves the team by swapping`() = withApi {
        val ash = registerAndGetToken("ash")
        val body = bodyOf(List(BOXES * BOX_SIZE) { Sent() } + Sent(teamSlot = 0))
        val imported = postJson("/api/captures/import", body, ash).jsonObject()
        assertEquals(0, imported.int("notStored"))

        val teamId = (BOXES * BOX_SIZE + 1).toString()
        assertEquals(noRoom, team(ash, "[]"))
        assertEquals(noRoom, team(ash, "[]", """{"box":1,"slot":0}"""))
        assertTrue(places(ash).startsWith("$teamId=T0 1=1:0"))

        // The one joining leaves its slot
        assertTrue(team(ash, "[5]").startsWith("200 "))
        assertTrue(places(ash).startsWith("5=T0 1=1:0"))
        assertTrue("$teamId=1:4" in places(ash))
        assertEquals(noRoom, team(ash, "[6]", """{"box":2,"slot":0}"""))
    }

    @Test
    fun `an imported team joins only an account without one`() = withApi {
        val ash = registerAndGetToken("ash")
        postJson("/api/captures/import", bodyOf(listOf(Sent(), Sent(teamSlot = 3, nickname = "  Sparky "), Sent(teamSlot = 1))), ash)
        assertEquals("3=T0 2=T1 1=1:0", places(ash))
        assertEquals("Sparky", copy(ash, 2).string("nickname"))

        postJson("/api/captures/import", bodyOf(listOf(Sent(teamSlot = 0, nickname = "  "))), ash)
        assertEquals("3=T0 2=T1 1=1:0 4=1:1", places(ash))
        assertEquals(JsonNull, copy(ash, 4)["nickname"])
    }

    @Test
    fun `an import with a bad nickname or team slot stores nothing`() = withApi {
        val ash = registerAndGetToken("ash")
        val nickname = postJson("/api/captures/import", bodyOf(listOf(Sent(), Sent(nickname = "a".repeat(21)))), ash)
        val slot = postJson("/api/captures/import", bodyOf(listOf(Sent(teamSlot = 6))), ash)

        assertEquals(
            """400 {"error":"nickname must be at most 20 characters, none of them control ones"}""",
            nickname.describe(),
        )
        assertEquals("""400 {"error":"teamSlot must be between 0 and 5"}""", slot.describe())
        assertEquals("", places(ash))
    }

    @Test
    fun `a nickname is trimmed, counted in code points and taken off when blank`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        import(ash, listOf(25))
        val bad = """400 {"error":"nickname must be at most 20 characters, none of them control ones"}"""
        val path = "/api/captures/copies/1/nickname"

        val twenty = "😀".repeat(20)
        val named = client.put(path) {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"nickname":"  $twenty "}""")
        }.jsonObject()
        assertEquals(1L, named.long("id"))
        assertEquals(twenty, named.string("nickname"))
        assertEquals(JsonNull, named["teamSlot"])
        assertEquals(twenty, copy(ash, 1).string("nickname"))

        assertEquals(bad, put(ash, path, """{"nickname":"${"a".repeat(21)}"}"""))
        assertEquals(bad, put(ash, path, """{"nickname":"a\u0000b"}"""))
        assertEquals(notFound, put(misty, path, """{"nickname":"Mine"}"""))

        for (blank in listOf("""{"nickname":"   "}""", """{"nickname":null}""")) {
            put(ash, path, """{"nickname":"Sparky"}""")
            assertTrue(put(ash, path, blank).startsWith("200 "))
            assertEquals(JsonNull, copy(ash, 1)["nickname"])
        }
    }

    private data class Sent(val teamSlot: Int? = null, val nickname: String? = null)

    private val sealedAt = AtomicLong()

    private fun bodyOf(copies: List<Sent>) = copies.joinToString(",", """{"copies":[""", "]}") { sent ->
        val copy = SealedCopy.of(newPokemon(25, false, 5), Instant.ofEpochMilli(sealedAt.incrementAndGet()), false)
        val nickname = sent.nickname?.let { ""","nickname":"$it"""" }.orEmpty()
        val teamSlot = sent.teamSlot?.let { ""","teamSlot":$it""" }.orEmpty()
        """{"seal":"${testGuestWallets.seal(copy)}"$nickname$teamSlot}"""
    }

    private suspend fun ApplicationTestBuilder.import(token: String, pokemonIds: List<Int>) {
        postJson("/api/captures/import", importBody(pokemonIds), token)
    }

    private suspend fun ApplicationTestBuilder.put(token: String, path: String, body: String) =
        client.put(path) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }.describe()

    private suspend fun ApplicationTestBuilder.team(token: String, copyIds: String, to: String? = null) =
        put(token, "/api/captures/team", """{"copyIds":$copyIds${to?.let { ""","to":$it""" }.orEmpty()}}""")

    private suspend fun ApplicationTestBuilder.hire(token: String, copyId: Long) =
        postJson("/api/idle/farm/workers", """{"copyIds":[$copyId]}""", token).describe()

    private suspend fun ApplicationTestBuilder.list(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()

    private suspend fun ApplicationTestBuilder.copy(token: String, id: Long): JsonObject =
        list(token).single { it.long("id") == id }

    /** Every copy in the order of the list, as `id=box:slot` or `id=T` and its place in the team. */
    private suspend fun ApplicationTestBuilder.places(token: String) = list(token).joinToString(" ") {
        val teamSlot = it["teamSlot"] as JsonPrimitive
        if (teamSlot == JsonNull) {
            "${it.long("id")}=${it.int("box")}:${it.int("slot")}"
        } else {
            assertEquals(listOf(JsonNull, JsonNull), listOf(it["box"], it["slot"]))
            "${it.long("id")}=T${teamSlot.content}"
        }
    }
}
