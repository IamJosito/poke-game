package dev.pokegame.prices

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.buyUpgrade
import dev.pokegame.support.column
import dev.pokegame.support.describe
import dev.pokegame.support.execute
import dev.pokegame.support.giveCopies
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.copies
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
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
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

/** The regular customer and the personal trainer of the shiny token shop. Ash is user 1. */
class PriceUpgradesTest {
    @Test
    fun `halves round up, once for each unit`() {
        assertEquals(3, percentOf(5, 50))
        assertEquals(185, percentOf(205, 90))
        assertEquals(180, percentOf(200, 90))
        assertEquals(0, percentOf(0, 90))
        assertEquals(1, percentOf(1, 50))
    }

    @Test
    fun `a regular customer pays a tenth less in the shop`() = withApi { db ->
        val ash = rich(db)
        assertEquals("""200 {"prices":[]}""", prices(ash))

        buyUpgrade(ash, db, "regular-customer")

        assertEquals("""200 {"prices":[],"shopPercent":90}""", prices(ash))
        assertEquals("""200 {"prices":[]}""", client.get("/api/prices").describe())
        val old = checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":2}]""", 400)
        assertContains(old, """"code":"PRICE_CHANGED"""")
        assertContains(checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":2}]""", 360), """200 {"charged":360""")
    }

    @Test
    fun `the discount goes on top of the price of an admin, once for each unit`() = withApi { db ->
        val ash = rich(db)
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        client.put("/api/admin/prices/ball/poke-ball") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"priceType":"buy","price":205}""")
        }
        buyUpgrade(ash, db, "regular-customer")

        // 184.5 rounds to 185 each, so three are 555 and not 553.5
        assertContains(checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":3}]""", 555), """"charged":555""")
    }

    @Test
    fun `a pickaxe is a tenth cheaper too`() = withApi { db ->
        val ash = rich(db)
        db.giveCopper()
        assertContains(mine(ash), """"id":"copper","price":4500""")

        buyUpgrade(ash, db, "regular-customer")

        assertContains(mine(ash), """"id":"copper","price":4050""")
        val bought = client.post("/api/idle/mine/pickaxes/copper/buy?expectedPrice=4050") { bearerAuth(ash) }.describe()
        assertTrue(bought.startsWith("200 "), bought)
        assertEquals("5950", db.column("SELECT pokedollars FROM wallets"))
    }

    @Test
    fun `a personal trainer halves the training`() = withApi { db ->
        val ash = rich(db)
        giveCopies(ash, listOf(25))
        assertEquals(10_000 - 3 * 5, train(ash, "[3,0,0,0,0,0]", db))

        buyUpgrade(ash, db, "personal-trainer")

        assertEquals("""200 {"prices":[],"trainingPercent":50}""", prices(ash))
        // Three points at 3 each, 2.5 rounded up
        assertEquals(10_000 - 3 * 5 - 3 * 3, train(ash, "[6,0,0,0,0,0]", db))
    }

    private fun DataSource.giveCopper() = execute(
        "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (1, 'copper', 15)",
    )

    private suspend fun ApplicationTestBuilder.rich(db: DataSource): String {
        val ash = registerAndGetToken("ash")
        db.execute("INSERT INTO wallets (user_id, pokedollars) VALUES (1, 10000)")
        return ash
    }

    private suspend fun ApplicationTestBuilder.prices(token: String) =
        client.get("/api/prices") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.mine(token: String) =
        client.get("/api/idle/mine") { bearerAuth(token) }.bodyAsText()

    private suspend fun ApplicationTestBuilder.checkout(token: String, items: String, total: Long) =
        postJson("/api/shop/checkout", """{"items":$items,"total":$total}""", token).describe()

    /** Gives the first copy those points, keeping everything else, and answers the money left */
    private suspend fun ApplicationTestBuilder.train(token: String, points: String, db: DataSource): Int {
        val copy = client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().first()
        val moves = (copy["moves"] as JsonArray).map { (it as JsonObject).string("id") }
        val slots = (moves.map { "\"$it\"" } + List(4 - moves.size) { "null" }).joinToString(",", "[", "]")
        val answer = postJson(
            "/api/captures/copies/${copy.long("id")}/training",
            """{"points":$points,"moves":$slots,"nature":"${copy.string("nature")}","ability":"${copy.string("ability")}"}""",
            token,
        ).describe()
        assertTrue(answer.startsWith("200 "), answer)
        return db.column("SELECT pokedollars FROM wallets").toInt()
    }
}
