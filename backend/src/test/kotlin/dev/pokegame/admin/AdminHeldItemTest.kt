package dev.pokegame.admin

import dev.pokegame.items.giveObject
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.jsonObject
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
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse

/** The item a Pokémon given by an admin holds. Ash, the admin, is user 1 and Brock user 2. */
class AdminHeldItemTest {
    private val clock = TestClock()

    @Test
    fun `each copy brings its berry, without taking any from the bag`() = admin { _, ash, brock ->
        assertEquals("201", give(ash, """{"pokemonId":25,"level":10,"quantity":3,"heldItem":"sitrus-berry"}"""))

        assertEquals("sitrus-berry sitrus-berry sitrus-berry", held(brock))
        assertEquals("""200 {"items":[{"id":"sitrus-berry","quantity":0,"copyIds":[1,2,3]}]}""", items(brock))
        val entry = history(ash)
        assertEquals("POKEMON_ADDED sitrus-berry", "${entry.text("action")} ${entry.text("heldItem")}")
        val notices = client.get("/api/notices") { bearerAuth(brock) }.describe()
        assertContains(notices, """"heldItem":"sitrus-berry"""")
    }

    @Test
    fun `an item becomes of the account, held, and is not given twice`() = admin { _, ash, brock ->
        val body = """{"pokemonId":25,"level":10,"heldItem":"leftovers"}"""
        assertEquals("201", give(ash, body))

        assertEquals("leftovers", held(brock))
        assertEquals("""200 {"items":[{"id":"leftovers","quantity":0,"copyIds":[1]}]}""", items(brock))
        assertEquals(
            """409 {"error":"the account already has that item","code":"HELD_ITEM_OWNED"}""",
            postJson("/api/admin/users/2/pokemon", body, ash).describe(),
        )
        assertEquals("leftovers", held(brock))
    }

    @Test
    fun `an item there is not, or several copies with the only one, are refused`() = admin { _, ash, brock ->
        for (fields in listOf(""""quantity":1,"heldItem":"poke-ball"""", """"quantity":2,"heldItem":"leftovers"""")) {
            val line = """{"pokemonId":25,"level":10,$fields}"""
            val answer = postJson("/api/admin/users/2/pokemon", line, ash).describe()
            assertContains(answer, """"code":"INVALID_HELD_ITEM"""")
            assertEquals("""400 {"error":"a resource or its quantity is not valid"}""", batch(ash, line))
        }
        assertEquals("", held(brock))
    }

    @Test
    fun `a batch gives the Pokémon without the item the account has, and says so`() = admin { db, ash, brock ->
        transaction(Database.connect(db)) { giveObject(2, "leftovers") }
        val lines = """{"pokemonId":25,"level":10,"quantity":1,"heldItem":"leftovers"},""" +
            """{"pokemonId":1,"level":10,"quantity":1,"heldItem":"life-orb"},""" +
            """{"pokemonId":4,"level":10,"quantity":1,"heldItem":"life-orb"},""" +
            """{"pokemonId":7,"level":10,"quantity":2,"heldItem":"oran-berry"}"""

        assertEquals(
            """200 {"resources":[""" +
                """{"pokemonId":25,"shiny":false,"level":10,"heldItem":"leftovers","quantity":1,"applied":1,"heldItemSkipped":true},""" +
                """{"pokemonId":1,"shiny":false,"level":10,"heldItem":"life-orb","quantity":1,"applied":1},""" +
                """{"pokemonId":4,"shiny":false,"level":10,"heldItem":"life-orb","quantity":1,"applied":1,"heldItemSkipped":true},""" +
                """{"pokemonId":7,"shiny":false,"level":10,"heldItem":"oran-berry","quantity":2,"applied":2}]}""",
            batch(ash, lines),
        )
        assertEquals("- life-orb - oran-berry oran-berry", held(brock))
        // The history only says the items that really arrived
        val given = history(ash)["resources"]!!.jsonArray.map { it.jsonObject["heldItem"]?.jsonPrimitive?.content }
        assertEquals(listOf(null, "life-orb", null, "oran-berry"), given)
    }

    @Test
    fun `a unique Pokémon already owned brings nothing`() = admin { _, ash, brock ->
        batch(ash, """{"pokemonId":150,"level":70,"quantity":1}""")
        batch(ash, """{"pokemonId":150,"level":70,"quantity":1,"heldItem":"leftovers"}""")

        assertEquals("""200 {"items":[]}""", items(brock))
    }

    @Test
    fun `a saved set and the starting batch keep the item, and a visitor gets none`() = admin { _, ash, _ ->
        val line = """{"pokemonId":25,"level":10,"quantity":1,"heldItem":"leftovers"}"""
        val set = """{"name":"Pikachu","icon":"game:assets/a.png","resources":[$line]}"""
        assertContains(postJson("/api/admin/sets", set, ash).describe(), """"heldItem":"leftovers"""")
        assertFalse("heldItemSkipped" in postJson("/api/admin/sets/1/apply", "", ash).describe())
        assertContains(postJson("/api/admin/sets/1/apply", "", ash).describe(), """"heldItemSkipped":true""")
        assertEquals("leftovers -", held(ash))

        client.put("/api/admin/starting-batch") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"resources":[$line]}""")
        }
        assertFalse("heldItem\":\"" in postJson("/api/guest-wallet/inventory", "{}").describe())
        val misty = registerAndGetToken("misty")
        assertContains(client.get("/api/inventory") { bearerAuth(misty) }.describe(), """"heldItem":"leftovers"""")
        assertEquals("leftovers", held(misty))
    }

    private fun admin(block: suspend ApplicationTestBuilder.(DataSource, String, String) -> Unit) =
        withApi(clock) { db ->
            val ash = registerAndGetToken("ash")
            promoteLocalAdmins(db, "ash")
            postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
            block(db, ash, registerAndGetToken("brock"))
        }

    private suspend fun ApplicationTestBuilder.give(token: String, body: String) =
        postJson("/api/admin/users/2/pokemon", body, token).describe()

    private suspend fun ApplicationTestBuilder.batch(token: String, lines: String) =
        postJson("/api/admin/users/2/batch", """{"operation":"give","resources":[$lines]}""", token).describe()

    private suspend fun ApplicationTestBuilder.items(token: String) =
        client.get("/api/held-items") { bearerAuth(token) }.describe()

    /** What each copy holds, in the order of the Boxes, "-" for nothing. */
    private suspend fun ApplicationTestBuilder.held(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().joinToString(" ") {
            it["heldItem"]?.takeIf { item -> item != JsonNull }?.jsonPrimitive?.content ?: "-"
        }

    private suspend fun ApplicationTestBuilder.history(token: String) =
        client.get("/api/admin/history") { bearerAuth(token) }.jsonObject()["entries"]!!.jsonArray[0].jsonObject

    private fun JsonObject.text(field: String) = this[field]!!.jsonPrimitive.content
}
