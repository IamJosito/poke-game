package dev.pokegame.shop

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.giveObject
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.describe
import dev.pokegame.support.importBody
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
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse

/** The items to hold and the berries of the battles in the shop. Ash is user 1. */
class HeldItemShopTest {
    private val owned = """409 {"error":"Something in the cart is already yours"}"""

    @Test
    fun `an item to hold is bought once and can be held`() = withApi { db ->
        val ash = rich("ash", db)

        val bought = checkout(ash, line("held-item", "charcoal"))
        assertContains(bought, "200 ")
        assertContains(bought, """"charged":4000,"gifts":[]""")
        assertEquals("""200 {"items":[{"id":"charcoal","quantity":1,"copyIds":[]}]}""", items(ash))
        assertEquals("0", query(db, "SELECT count(*) FROM owned_cosmetics"))

        assertEquals(owned, checkout(ash, line("held-item", "charcoal")))
        // It is still the trainer's while a Pokémon holds it
        postJson("/api/captures/import", importBody(listOf(1)), ash)
        assertContains(hold(ash, "charcoal"), "200 ")
        assertEquals(owned, checkout(ash, line("held-item", "charcoal")))
        assertEquals("96000", money(db))
    }

    @Test
    fun `nothing is bought with an item already owned, sold to nobody or twice`() = withApi { db ->
        val ash = rich("ash", db)
        transaction(Database.connect(db)) { giveObject(1, "magnet") }

        assertEquals(owned, checkout(ash, line("held-item", "magnet"), line("ball", "poke-ball")))
        for (id in listOf("leftovers", "oran-berry", "poke-ball", "red-orb")) {
            assertEquals("""400 {"error":"$id is not sold"}""", checkout(ash, line("held-item", id)))
        }
        assertEquals("""400 {"error":"charcoal is not sold"}""", checkout(ash, line("berry", "charcoal")))
        assertEquals("""400 {"error":"an item to hold is bought once"}""", checkout(ash, line("held-item", "charcoal", 2)))
        assertEquals("100000", money(db))
        assertEquals("magnet", query(db, "SELECT item_id FROM held_items"))
    }

    @Test
    fun `several purchases at once buy an item only once`() = withApi { db ->
        val ash = rich("ash", db)

        val answers = coroutineScope {
            List(8) { async { checkout(ash, line("held-item", "charcoal")) } }.awaitAll()
        }

        assertEquals(1, answers.count { it.startsWith("200 ") })
        assertEquals(7, answers.count { it == owned })
        assertEquals("96000", money(db))
        assertEquals("1", query(db, "SELECT count(*) FROM held_items"))
    }

    @Test
    fun `the berries of the battles pile up and only the balls count for the gift`() = withApi { db ->
        val ash = rich("ash", db)
        fun quantity() = query(db, "SELECT quantity FROM inventory_items WHERE item_id = 'sitrus-berry'")

        val bought = checkout(ash, line("berry", "sitrus-berry", 9), line("held-item", "charcoal"), line("ball", "poke-ball"))
        assertContains(bought, """"charged":17700,"gifts":[]""")
        checkout(ash, line("berry", "sitrus-berry", 2))
        assertEquals("11", quantity())
        assertContains(checkout(ash, line("berry", "sitrus-berry", 999)), """"code":"ITEM_LIMIT"""")

        // They do nothing in a capture
        val used = postJson("/api/inventory/berries", """{"berry":"sitrus-berry"}""", ash).describe()
        assertEquals("""400 {"error":"berry is not a berry of the shop"}""", used)
        assertEquals("11", quantity())
    }

    @Test
    fun `one of each item fits in a cart`() = withApi { db ->
        val ash = rich("ash", db)
        val all = HeldItemCatalog.ITEMS.map { it.id }
            .filter { Shop.price(ItemKind.HELD_ITEM, it) != null }

        assertEquals(172, all.size)
        assertContains(checkout(ash, *all.map { line("held-item", it) }.toTypedArray()), "402 ")
    }

    @Test
    fun `the price an admin sets is the one charged`() = withApi { db ->
        val ash = rich("ash", db)
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        client.put("/api/admin/prices/held-item/charcoal") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"priceType":"buy","price":1234}""")
        }

        assertEquals(
            """{"prices":[{"kind":"held-item","id":"charcoal","price":1234}]}""",
            client.get("/api/prices").bodyAsText(),
        )
        assertContains(checkout(ash, line("held-item", "charcoal"), total = 4000), """"code":"PRICE_CHANGED"""")
        assertContains(checkout(ash, line("held-item", "charcoal"), total = 1234), """"charged":1234""")
    }

    @Test
    fun `a visitor buys neither items to hold nor the berries of the battles`() = withApi {
        for ((kind, id) in listOf("held-item" to "charcoal", "berry" to "sitrus-berry")) {
            val answer = postJson("/api/guest-wallet/checkout", """{"items":[${line(kind, id)}]}""").describe()
            assertEquals("""400 {"error":"$id needs an account"}""", answer)
        }
        val known = postJson("/api/guest-wallet/checkout", """{"items":[${line("berry", "cheri-berry")}]}""").describe()
        assertFalse("account" in known)
    }

    private fun line(kind: String, id: String, quantity: Int = 1) =
        """{"kind":"$kind","id":"$id","quantity":$quantity}"""

    private suspend fun ApplicationTestBuilder.checkout(token: String, vararg lines: String, total: Long? = null) =
        postJson(
            "/api/shop/checkout",
            """{"items":[${lines.joinToString(",")}]${total?.let { ""","total":$it""" }.orEmpty()}}""",
            token,
        ).describe()

    private suspend fun ApplicationTestBuilder.items(token: String) =
        client.get("/api/held-items") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.hold(token: String, itemId: String) =
        client.put("/api/captures/copies/1/held-item") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"itemId":"$itemId"}""")
        }.describe()

    /** An account with ₽100.000 */
    private suspend fun ApplicationTestBuilder.rich(username: String, db: DataSource): String {
        val token = registerAndGetToken(username)
        client.get("/api/wallet") { bearerAuth(token) }
        db.connection.use {
            it.createStatement().executeUpdate(
                "INSERT INTO wallets (user_id, pokedollars) VALUES (1, 100000) " +
                    "ON CONFLICT (user_id) DO UPDATE SET pokedollars = 100000",
            )
        }
        return token
    }

    private fun money(db: DataSource) = query(db, "SELECT pokedollars FROM wallets WHERE user_id = 1")

    private fun query(db: DataSource, sql: String): String = db.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString(",")
}
