package dev.pokegame.items

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** Ash is user 1, with copies 1 to 4 in the first slots of Box 1, and starts without items to hold. */
class HeldItemRoutesTest {
    private val repeated = """409 {"error":"Two Pokémon of the team cannot hold the same item","code":"ITEM_REPEATED"}"""
    private val reserved =
        """409 {"error":"That Pokémon waits for the answer of a friend or fights one","code":"COPY_RESERVED"}"""
    private val notOwned = """409 {"error":"You do not have that item","code":"ITEM_NOT_OWNED"}"""

    @Test
    fun `both routes need a session`() = withApi {
        val login = """401 {"error":"login required"}"""

        assertEquals(login, client.get("/api/held-items").describe())
        assertEquals(login, hold("nobody", 1, null).describe())
    }

    @Test
    fun `an item is held, passed to another copy and taken off, and there is always one`() = ash { db, ash ->
        assertEquals("", items(ash))
        assertTrue(give(db, 1, "leftovers"))
        assertFalse(give(db, 1, "leftovers"))
        assertEquals("leftovers=1", items(ash))

        val answer = hold(ash, 1, "leftovers").jsonObject()
        assertEquals("1 leftovers", "${answer.long("id")} ${answer.string("heldItem")}")
        assertEquals("leftovers=0@1", items(ash))
        assertEquals("1=leftovers", held(ash))

        hold(ash, 2, "leftovers")
        assertEquals("leftovers=0@2", items(ash))
        assertEquals("2=leftovers", held(ash))

        // Again the same changes nothing
        hold(ash, 2, "leftovers")
        assertEquals("leftovers=0@2", items(ash))

        assertEquals(JsonNull, hold(ash, 2, null).jsonObject()["heldItem"])
        assertEquals(JsonNull, hold(ash, 2, null).jsonObject()["heldItem"])
        assertEquals("leftovers=1", items(ash))
        assertEquals("", held(ash))
    }

    @Test
    fun `holding another item gives the one before back`() = ash { db, ash ->
        give(db, 1, "leftovers")
        give(db, 1, "life-orb")
        berries(db, 1, "oran-berry", 2)
        hold(ash, 1, "leftovers")

        hold(ash, 1, "life-orb")
        assertEquals("leftovers=1 life-orb=0@1 oran-berry=2", items(ash))
        hold(ash, 1, "oran-berry")
        assertEquals("leftovers=1 life-orb=1 oran-berry=1@1", items(ash))
        // The item of another copy, and the berry it had goes back
        hold(ash, 2, "leftovers")
        hold(ash, 1, "leftovers")
        assertEquals("leftovers=0@1 life-orb=1 oran-berry=2", items(ash))
        assertEquals("1=leftovers", held(ash))
    }

    @Test
    fun `a berry held leaves the bag and comes back, and the last one passes from copy to copy`() = ash { db, ash ->
        berries(db, 1, "cheri-berry", 2)
        hold(ash, 1, "cheri-berry")
        assertEquals("cheri-berry=1@1", items(ash))
        assertEquals("1", query(db, "SELECT quantity FROM inventory_items WHERE item_id = 'cheri-berry'"))

        // In a capture only the ones of the bag are used
        assertTrue(postJson("/api/inventory/berries", """{"berry":"cheri-berry"}""", ash).describe().startsWith("200 "))
        assertEquals(HttpStatusCode.Conflict, postJson("/api/inventory/berries", """{"berry":"cheri-berry"}""", ash).status)
        assertEquals("cheri-berry=0@1", items(ash))

        hold(ash, 2, "cheri-berry")
        assertEquals("cheri-berry=0@2", items(ash))
        hold(ash, 2, null)
        assertEquals("cheri-berry=1", items(ash))
    }

    @Test
    fun `a full bag still takes the berry back`() = ash { db, ash ->
        berries(db, 1, "oran-berry", 999)
        hold(ash, 1, "oran-berry")
        berries(db, 1, "oran-berry", 999)

        hold(ash, 1, null)

        assertEquals("oran-berry=1000", items(ash))
    }

    @Test
    fun `what cannot be held is refused and changes nothing`() = ash { db, ash ->
        registerAndGetToken("misty")
        give(db, 2, "leftovers")
        berries(db, 1, "poke-ball", 5)
        val unknown = """400 {"error":"There is no such item to hold","code":"UNKNOWN_ITEM"}"""

        assertEquals("""404 {"error":"That copy does not exist"}""", hold(ash, 99, null).describe())
        assertEquals("""400 {"error":"copyId must be a positive integer"}""", hold(ash, 0, null).describe())
        assertEquals(unknown, hold(ash, 1, "poke-ball").describe())
        assertEquals(unknown, hold(ash, 1, "red-orb").describe())
        assertEquals(notOwned, hold(ash, 1, "leftovers").describe())
        assertEquals(notOwned, hold(ash, 1, "oran-berry").describe())
        assertEquals("", held(ash))
        for (id in listOf("oran-berry", "poke-ball")) {
            assertFailsWith<IllegalArgumentException> { give(db, 1, id) }
        }
    }

    @Test
    fun `two of the team never hold the same`() = ash { db, ash ->
        berries(db, 1, "oran-berry", 3)
        give(db, 1, "leftovers")
        team(ash, "[1,2]")
        hold(ash, 1, "oran-berry")

        assertEquals(repeated, hold(ash, 2, "oran-berry").describe())
        assertEquals("oran-berry=2@1", items(ash).substringAfter(' '))

        // Out of the team it can, but then it does not join
        hold(ash, 3, "oran-berry")
        assertEquals("1=oran-berry 3=oran-berry", held(ash))
        assertEquals(repeated, team(ash, "[1,2,3]"))
        assertEquals("1=oran-berry 3=oran-berry", held(ash))
        assertEquals("1,2", query(db, "SELECT id FROM pokemon_copies WHERE team_slot IS NOT NULL ORDER BY team_slot"))

        // The other one leaves at the same time
        assertTrue(team(ash, "[3,2]").startsWith("200 "))
        // An item passed inside the team is not repeated, nor the last berry
        hold(ash, 2, "leftovers")
        hold(ash, 3, "leftovers")
        assertEquals("1=oran-berry 3=leftovers", held(ash))
        berries(db, 1, "oran-berry", 0)
        hold(ash, 2, "oran-berry")
        assertEquals("2=oran-berry 3=leftovers", held(ash))
        hold(ash, 3, "oran-berry")
        assertEquals("3=oran-berry", held(ash))
    }

    @Test
    fun `the last berries come from the team first`() = ash { db, ash ->
        berries(db, 1, "oran-berry", 2)
        hold(ash, 1, "oran-berry")
        hold(ash, 2, "oran-berry")
        team(ash, "[2,3]")

        hold(ash, 3, "oran-berry")

        assertEquals("1=oran-berry 3=oran-berry", held(ash))
    }

    @Test
    fun `releasing one or several gives their items back`() = ash { db, ash ->
        // Nobody can release them all
        giveCopies(ash, listOf(10))
        give(db, 1, "leftovers")
        berries(db, 1, "oran-berry", 2)
        berries(db, 1, "lum-berry", 1)
        hold(ash, 1, "leftovers")
        hold(ash, 2, "oran-berry")
        hold(ash, 3, "oran-berry")
        hold(ash, 4, "lum-berry")

        client.delete("/api/captures/copies/1") { bearerAuth(ash) }
        assertEquals("leftovers=1 lum-berry=0@4 oran-berry=0@2,3", items(ash))
        postJson("/api/captures/copies/release", """{"copyIds":[2,3,4]}""", ash)
        assertEquals("leftovers=1 lum-berry=1 oran-berry=2", items(ash))
    }

    @Test
    fun `an admin taking copies gives their items back, and a reset takes everything`() = ash { db, ash ->
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        give(db, 1, "leftovers")
        berries(db, 1, "oran-berry", 1)
        hold(ash, 3, "leftovers")
        hold(ash, 4, "oran-berry")

        val taken = postJson(
            "/api/admin/users/1/batch",
            """{"operation":"remove","resources":[""" +
                """{"pokemonId":4,"shiny":false,"level":5,"quantity":1},""" +
                """{"pokemonId":7,"shiny":false,"level":5,"quantity":1}]}""",
            ash,
        ).describe()
        assertTrue(taken.startsWith("200 "), taken)
        assertEquals("2", query(db, "SELECT count(*) FROM pokemon_copies"))
        assertEquals("leftovers=1 oran-berry=1", items(ash))

        hold(ash, 1, "leftovers")
        assertEquals("204", client.post("/api/admin/users/1/reset") { bearerAuth(ash) }.describe())
        assertEquals("", items(ash))
    }

    @Test
    fun `a traded copy travels without its item, which stays with its owner`() = friends { db, ash, brock ->
        give(db, 1, "leftovers")
        give(db, 2, "leftovers")
        berries(db, 2, "oran-berry", 1)
        hold(ash, 1, "leftovers")
        hold(brock, 5, "oran-berry")
        val offer = postJson("/api/friends/2/trades", """{"copyId":1,"pokemonId":25}""", ash).jsonObject().long("id")
        assertEquals("1=leftovers", held(ash))

        val got = postJson("/api/friends/trades/$offer/accept", """{"copyId":5}""", brock).jsonObject()

        assertEquals(JsonNull, (got["copy"] as JsonObject)["heldItem"])
        assertEquals("leftovers=1", items(ash))
        assertEquals("leftovers=1 oran-berry=1", items(brock))
        assertEquals("", held(ash) + held(brock))
        assertEquals("2", query(db, "SELECT user_id FROM pokemon_copies WHERE id = 1"))
    }

    @Test
    fun `a gift travels without its item, and rejecting it changes nothing`() = friends { db, ash, brock ->
        berries(db, 1, "oran-berry", 1)
        hold(ash, 1, "oran-berry")
        val rejected = postJson("/api/friends/2/gifts", """{"copyId":1}""", ash).jsonObject().long("id")
        client.post("/api/friends/gifts/$rejected/reject") { bearerAuth(brock) }
        assertEquals("oran-berry=0@1", items(ash))

        val gift = postJson("/api/friends/2/gifts", """{"copyId":1}""", ash).jsonObject().long("id")
        client.post("/api/friends/gifts/$gift/accept") { bearerAuth(brock) }

        assertEquals("oran-berry=1", items(ash))
        assertEquals("", items(brock) + held(brock))
    }

    @Test
    fun `the item of a reserved copy does not change`() = friends { db, ash, _ ->
        give(db, 1, "leftovers")
        give(db, 1, "life-orb")
        berries(db, 1, "oran-berry", 1)
        hold(ash, 1, "leftovers")
        hold(ash, 2, "oran-berry")
        postJson("/api/friends/2/gifts", """{"copyId":1}""", ash)
        postJson("/api/friends/2/gifts", """{"copyId":2}""", ash)

        assertEquals(reserved, hold(ash, 1, null).describe())
        assertEquals(reserved, hold(ash, 1, "life-orb").describe())
        // Nor from another copy
        assertEquals(reserved, hold(ash, 3, "leftovers").describe())
        assertEquals(reserved, hold(ash, 3, "oran-berry").describe())
        assertEquals("1=leftovers 2=oran-berry", held(ash))
    }

    @Test
    fun `several requests at once neither copy nor lose an item`() = ash { db, ash ->
        give(db, 1, "leftovers")
        berries(db, 1, "oran-berry", 2)
        team(ash, "[1,2]")

        coroutineScope {
            (1..24).map { n ->
                async {
                    when (n % 4) {
                        0 -> hold(ash, n % 3 + 1L, "leftovers")
                        1 -> hold(ash, n % 4 + 1L, "oran-berry")
                        2 -> hold(ash, n % 3 + 1L, null)
                        else -> hold(ash, n % 2 + 1L, "oran-berry")
                    }.status.value
                }
            }.awaitAll().forEach { assertTrue(it == 200 || it == 409, "$it") }
        }

        assertEquals("1", query(db, "SELECT count(*) FROM held_items"))
        assertTrue(query(db, "SELECT count(*) FROM pokemon_copies WHERE held_item = 'leftovers'").toInt() <= 1)
        val berries = "SELECT (SELECT quantity FROM inventory_items WHERE item_id = 'oran-berry') + " +
            "(SELECT count(*) FROM pokemon_copies WHERE held_item = 'oran-berry')"
        assertEquals("2", query(db, berries))
        val inTeam = "SELECT count(*) - count(DISTINCT held_item) FROM pokemon_copies " +
            "WHERE team_slot IS NOT NULL AND held_item IS NOT NULL"
        assertEquals("0", query(db, inTeam))
    }

    @Test
    fun `holding a berry and joining the team at once never repeats it`() = ash { db, ash ->
        berries(db, 1, "oran-berry", 2)
        repeat(5) {
            hold(ash, 1, "oran-berry")
            hold(ash, 2, null)
            team(ash, "[1]")
            coroutineScope {
                listOf(async { hold(ash, 2, "oran-berry") }, async { team(ash, "[1,2]") }).awaitAll()
            }
            val holders = "SELECT count(*) FROM pokemon_copies WHERE team_slot IS NOT NULL AND held_item IS NOT NULL"
            assertEquals("1", query(db, holders))
        }
    }

    private fun ash(block: suspend ApplicationTestBuilder.(DataSource, String) -> Unit) = withApi { db ->
        val ash = registerAndGetToken("ash")
        giveCopies(ash, listOf(25, 1, 4, 7))
        block(db, ash)
    }

    /** Brock is user 2 and has copy 5. */
    private fun friends(block: suspend ApplicationTestBuilder.(DataSource, String, String) -> Unit) = ash { db, ash ->
        val brock = registerAndGetToken("brock")
        giveCopies(brock, listOf(25))
        postJson("/api/friends/requests", """{"username":"brock"}""", ash)
        postJson("/api/friends/requests", """{"username":"ash"}""", brock)
        block(db, ash, brock)
    }

    private suspend fun ApplicationTestBuilder.hold(token: String, copyId: Long, itemId: String?): HttpResponse =
        client.put("/api/captures/copies/$copyId/held-item") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"itemId":${itemId?.let { "\"$it\"" }}}""")
        }

    private suspend fun ApplicationTestBuilder.team(token: String, copyIds: String): String =
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":$copyIds}""")
        }.describe()

    /** What the user has, by id, as "id=quantity@holders". */
    private suspend fun ApplicationTestBuilder.items(token: String): String =
        (client.get("/api/held-items") { bearerAuth(token) }.jsonObject()["items"] as JsonArray)
            .map { it as JsonObject }
            .sortedBy { it.string("id") }
            .joinToString(" ") {
                val holders = it["copyIds"].toString().trim('[', ']')
                "${it.string("id")}=${it.long("quantity")}" + if (holders.isEmpty()) "" else "@$holders"
            }

    /** Which copies hold something, as "copy=item". */
    private suspend fun ApplicationTestBuilder.held(token: String): String =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()
            .filter { it["heldItem"] != JsonNull }
            .sortedBy { it.long("id") }
            .joinToString(" ") { "${it.long("id")}=${it.string("heldItem")}" }

    private fun give(db: DataSource, userId: Long, itemId: String): Boolean =
        transaction(Database.connect(db)) { giveObject(userId, itemId) }

    private fun berries(db: DataSource, userId: Long, itemId: String, quantity: Int) {
        db.connection.use { connection ->
            connection.createStatement().use {
                it.executeUpdate(
                    "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES ($userId, '$itemId', $quantity) " +
                        "ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = $quantity",
                )
            }
        }
    }

    private fun query(db: DataSource, sql: String): String = db.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString(",")
}
