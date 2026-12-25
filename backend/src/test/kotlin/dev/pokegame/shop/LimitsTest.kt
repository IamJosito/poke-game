package dev.pokegame.shop

import dev.pokegame.support.catchWild
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.testGuestWallets
import dev.pokegame.support.withApi
import dev.pokegame.wallet.GuestWallet
import dev.pokegame.wallet.Limits
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addCapped
import dev.pokegame.wallet.plusCapped
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.statement.bodyAsText
import java.util.UUID
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** The most pokédollars, shiny tokens and items a trainer can hold, everywhere they are added. */
class LimitsTest {
    @Test
    fun `adding stops at the limit, taking never does and what is above stays`() {
        assertEquals(999, addCapped(997, 200, Limits.MAX_ITEMS))
        assertEquals(1_200, addCapped(1_200, 5, Limits.MAX_ITEMS))
        assertEquals(1_195, addCapped(1_200, -5, Limits.MAX_ITEMS))
        assertEquals(Money(999_999, 999), Money(999_000, 990).plusCapped(Money(5_000, 20)))
    }

    @Test
    fun `a purchase that does not fit is refused whole and charges nothing`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        exec(dataSource, "INSERT INTO wallets (user_id, pokedollars) VALUES (1, 50000)")
        exec(dataSource, "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (1, 'great-ball', 999), (1, 'premier-ball', 998)")

        val limit = """409 {"error":"An item of the cart would go past 999","code":"ITEM_LIMIT"}"""
        assertEquals(limit, checkout(ash, """[{"kind":"ball","id":"great-ball","quantity":1}]"""))
        assertEquals(
            limit,
            checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":5},{"kind":"ball","id":"great-ball","quantity":1}]"""),
        )
        assertEquals("""200 {"pokedollars":50000,"shinyTokens":0}""", client.get("/api/wallet") { bearerAuth(ash) }.describe())

        // 20 balls would bring 2 gift balls, but only 1 fits
        val bought = checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":20}]""")
        assertTrue(bought.startsWith("""200 {"charged":4000,"gifts":[{"id":"premier-ball","quantity":1}]"""), bought)
        assertEquals("999", query(dataSource, "SELECT quantity FROM inventory_items WHERE item_id = 'premier-ball'"))
        // With no room at all there is no gift
        val again = checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":10}]""")
        assertTrue(again.startsWith("""200 {"charged":2000,"gifts":[]"""), again)
    }

    @Test
    fun `a visitor's purchase that does not fit is refused too`() = withApi {
        val token = testGuestWallets.sign(
            GuestWallet(UUID.randomUUID(), Money(10_000), emptySet(), mapOf("poke-ball" to 995)),
        )

        assertEquals(
            """409 {"error":"An item of the cart would go past 999","code":"ITEM_LIMIT"}""",
            postJson("/api/guest-wallet/checkout", """{"items":[{"kind":"ball","id":"poke-ball","quantity":5}],"token":"$token"}""").describe(),
        )
    }

    @Test
    fun `earnings and a visitor's wallet only add what fits`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        exec(dataSource, "INSERT INTO wallets (user_id, pokedollars, shiny_tokens) VALUES (1, 999990, 999)")
        exec(dataSource, "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (1, 'poke-ball', 990)")

        val capture = catchWild(ash, dataSource).substringAfter(" ")
        assertTrue(capture.contains(""""wallet":{"pokedollars":999999,"shinyTokens":999}"""), capture)

        exec(dataSource, "UPDATE wallets SET pokedollars = 999000, shiny_tokens = 0")
        val wallet = testGuestWallets.sign(
            GuestWallet(UUID.randomUUID(), Money(5_000, 3), emptySet(), mapOf("poke-ball" to 20, "oran-berry" to 2)),
        )
        assertEquals(
            """200 {"earned":{"pokedollars":999,"shinyTokens":3,"firstCaptureBonus":0,"rarity":null,"arcade":false,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":999999,"shinyTokens":3}}""",
            postJson("/api/wallet/import", """{"token":"$wallet"}""", ash).describe(),
        )
        assertEquals("oran-berry 2, poke-ball 999", query(dataSource, "SELECT item_id || ' ' || quantity FROM inventory_items ORDER BY item_id"))

        // A visitor's earnings stop at the limit as well
        val rich = testGuestWallets.sign(GuestWallet(UUID.randomUUID(), Money(999_999), emptySet()))
        val guest = postJson("/api/guest-wallet/arcade", """{"captures":1,"token":"$rich"}""").bodyAsText()
        assertTrue(guest.contains(""""wallet":{"pokedollars":999999,"shinyTokens":0}"""), guest)
    }

    private suspend fun io.ktor.server.testing.ApplicationTestBuilder.checkout(token: String, items: String) =
        postJson("/api/shop/checkout", """{"items":$items}""", token).describe()

    private fun exec(dataSource: DataSource, sql: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()
}
