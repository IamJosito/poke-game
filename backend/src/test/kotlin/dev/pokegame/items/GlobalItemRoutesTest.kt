package dev.pokegame.items

import dev.pokegame.friends.copyInTeam
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.describe
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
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
import kotlin.test.assertContains
import kotlin.test.assertEquals

/** Ash is user 1. */
class GlobalItemRoutesTest {
    private fun state(id: String, owned: Boolean, enabled: Boolean) = """{"id":"$id","owned":$owned,"enabled":$enabled}"""

    private fun listed(share: Pair<Boolean, Boolean>, egg: Pair<Boolean, Boolean>, coin: Pair<Boolean, Boolean>) =
        """200 {"items":[${state("exp-share", share.first, share.second)},""" +
            """${state("lucky-egg", egg.first, egg.second)},${state("amulet-coin", coin.first, coin.second)}]}"""

    private val none = false to false
    private val on = true to true
    private val off = true to false

    @Test
    fun `they need a session, exist and are of the user to be turned on and off`() = withApi { db ->
        val login = """401 {"error":"login required"}"""
        assertEquals(login, client.get("/api/global-items").describe())
        assertEquals(login, turn("nobody", "lucky-egg", false))

        val ash = registerAndGetToken("ash")
        assertEquals(listed(none, none, none), globals(ash))
        assertEquals("""404 {"error":"there is no such global item"}""", turn(ash, "leftovers", false))
        assertEquals("""409 {"error":"that item is not yours"}""", turn(ash, "lucky-egg", true))

        give(db, "lucky-egg")
        assertEquals(listed(none, on, none), globals(ash))
        assertEquals(listed(none, off, none), turn(ash, "lucky-egg", false))
        assertEquals(listed(none, off, none), globals(ash))
        // Winning it again leaves it as it was
        give(db, "lucky-egg")
        assertEquals(listed(none, off, none), globals(ash))
        assertEquals(listed(none, on, none), turn(ash, "lucky-egg", true))
    }

    @Test
    fun `bought in the shop it is enabled`() = withApi { db ->
        val ash = registerAndGetToken("ash")
        db.run(
            "INSERT INTO wallets (user_id, pokedollars) VALUES (1, 100000) " +
                "ON CONFLICT (user_id) DO UPDATE SET pokedollars = 100000",
        )

        val cart = """{"items":[{"kind":"held-item","id":"lucky-egg","quantity":1},""" +
            """{"kind":"held-item","id":"amulet-coin","quantity":1}]}"""
        assertContains(postJson("/api/shop/checkout", cart, ash).describe(), "200 ")

        assertEquals(listed(none, on, on), globals(ash))
        // The shop still finds them among what is owned
        val owned = client.get("/api/held-items") { bearerAuth(ash) }.bodyAsText()
        assertContains(owned, """{"id":"lucky-egg","quantity":1,"copyIds":[]}""")
    }

    @Test
    fun `given by an admin, alone or in a batch, it is enabled, and it is taken back for good`() = withApi { db ->
        val ash = admin(db)
        val item = """{"itemId":"lucky-egg","quantity":1,"operation":"give"}"""
        assertContains(postJson("/api/admin/users/1/items", item, ash).describe(), "200 ")
        val batch = """{"operation":"give","resources":[{"itemId":"amulet-coin","quantity":1}]}"""
        assertContains(postJson("/api/admin/users/1/batch", batch, ash).describe(), "200 ")
        assertEquals(listed(none, on, on), globals(ash))

        turn(ash, "lucky-egg", false)
        val back = """{"itemId":"lucky-egg","quantity":1,"operation":"remove"}"""
        assertContains(postJson("/api/admin/users/1/items", back, ash).describe(), "200 ")
        assertEquals(listed(none, none, on), globals(ash))
        postJson("/api/admin/users/1/items", item, ash)
        assertEquals(listed(none, on, on), globals(ash))
    }

    @Test
    fun `an admin cannot give the Exp Share, which only comes from the Workshop, and a reset takes it`() = withApi { db ->
        val ash = admin(db)
        val item = """{"itemId":"exp-share","quantity":1,"operation":"give"}"""
        assertContains(postJson("/api/admin/users/1/items", item, ash).describe(), "400 ")
        val batch = """{"operation":"give","resources":[{"itemId":"exp-share","quantity":1}]}"""
        assertContains(postJson("/api/admin/users/1/batch", batch, ash).describe(), "400 ")
        assertEquals(listed(none, none, none), globals(ash))

        give(db, "exp-share")
        assertContains(postJson("/api/admin/me/lock-all", "", ash).describe(), "204")
        assertEquals(listed(none, none, none), globals(ash))
    }

    @Test
    fun `nobody can hold one, not even from the admin panel`() = withApi { db ->
        val ash = admin(db)
        db.run(copyInTeam(1, 25, "static"))
        give(db, "lucky-egg")
        give(db, "amulet-coin")

        for (item in listOf("lucky-egg", "amulet-coin", "exp-share")) {
            assertContains(hold(ash, item), """"code":"UNKNOWN_ITEM"""")
            val pokemon = """{"pokemonId":25,"level":10,"heldItem":"$item"}"""
            assertContains(postJson("/api/admin/users/1/pokemon", pokemon, ash).describe(), """"code":"INVALID_HELD_ITEM"""")
            val batch = """{"operation":"give","resources":[{"pokemonId":25,"level":10,"quantity":1,"heldItem":"$item"}]}"""
            assertContains(postJson("/api/admin/users/1/batch", batch, ash).describe(), "400 ")
        }
    }

    @Test
    fun `a battle keeps those there were when it started`() = withApi { db ->
        val ash = registerAndGetToken("ash")
        db.run(copyInTeam(1, 25, "static"))
        give(db, "lucky-egg")
        give(db, "amulet-coin")
        turn(ash, "amulet-coin", false)

        val battle = postJson("/api/battles", """{"mode":"story"}""", ash).jsonObject()
        assertEquals("""["lucky-egg"]""", battle.getValue("globalItems").toString())

        turn(ash, "lucky-egg", false)
        turn(ash, "amulet-coin", true)
        val current = client.get("/api/battles/current?mode=story") { bearerAuth(ash) }.jsonObject()
        assertEquals(battle.long("id"), current.long("id"))
        assertEquals("""["lucky-egg"]""", current.getValue("globalItems").toString())
    }

    private suspend fun ApplicationTestBuilder.admin(db: DataSource): String {
        val ash = registerAndGetToken("ash")
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        return ash
    }

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    /** As winning it does, which leaves the one there was as it was */
    private fun give(db: DataSource, item: String) =
        db.run("INSERT INTO held_items (user_id, item_id) VALUES (1, '$item') ON CONFLICT DO NOTHING")

    private suspend fun ApplicationTestBuilder.globals(token: String) =
        client.get("/api/global-items") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.turn(token: String, item: String, enabled: Boolean) =
        client.put("/api/global-items/$item") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"enabled":$enabled}""")
        }.describe()

    private suspend fun ApplicationTestBuilder.hold(token: String, item: String) =
        client.put("/api/captures/copies/1/held-item") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"itemId":"$item"}""")
        }.describe()
}
