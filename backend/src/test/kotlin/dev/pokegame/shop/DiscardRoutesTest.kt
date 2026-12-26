package dev.pokegame.shop

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.WalletRepository
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.server.testing.ApplicationTestBuilder
import org.jetbrains.exposed.v1.jdbc.Database
import kotlin.test.Test
import kotlin.test.assertEquals

class DiscardRoutesTest {
    @Test
    fun `some units or all of an item are thrown away`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        inventory(ash)
        // Ash is the first user of each test database
        WalletRepository(Database.connect(dataSource)).credit(1, Earnings(Money(800)))
        postJson("/api/shop/checkout", """{"items":[{"kind":"berry","id":"cheri-berry","quantity":1}]}""", ash)

        assertEquals(
            """200 {"pokeballs":[{"id":"poke-ball","quantity":7}],"berries":[{"id":"cheri-berry","quantity":1}],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}""",
            discard(ash, "poke-ball", 3).describe(),
        )
        assertEquals(
            """200 {"pokeballs":[{"id":"poke-ball","quantity":7}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}""",
            discard(ash, "cheri-berry", 1).describe(),
        )
        assertEquals(
            """200 {"pokeballs":[],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}""",
            discard(ash, "poke-ball", 7).describe(),
        )
        assertEquals(
            """200 {"pokeballs":[],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}""",
            inventory(ash).describe(),
        )
    }

    @Test
    fun `a discard that cannot be done changes nothing`() = withApi {
        val ash = registerAndGetToken("ash")
        inventory(ash)
        val notEnough = """409 {"error":"There are not that many of that item"}"""
        val badId = """400 {"error":"itemId is not valid"}"""
        val badQuantity = """400 {"error":"quantity must be at least 1"}"""

        assertEquals(notEnough, discard(ash, "poke-ball", 11).describe())
        assertEquals(notEnough, discard(ash, "ultra-ball", 1).describe())
        assertEquals(badQuantity, discard(ash, "poke-ball", 0).describe())
        assertEquals(badQuantity, discard(ash, "poke-ball", -5).describe())
        for (id in listOf("card-style:pixel", "theme:league", "Poke-Ball", "", "a".repeat(33))) {
            assertEquals(badId, discard(ash, id, 1).describe(), id)
        }
        assertEquals(
            """200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}""",
            inventory(ash).describe(),
        )
    }

    @Test
    fun `discarding needs a valid session`() = withApi {
        assertEquals(
            """401 {"error":"login required"}""",
            postJson("/api/inventory/discard", """{"itemId":"poke-ball","quantity":1}""").describe(),
        )
    }

    private suspend fun ApplicationTestBuilder.inventory(token: String) =
        client.get("/api/inventory") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.discard(token: String, itemId: String, quantity: Int) =
        postJson("/api/inventory/discard", """{"itemId":"$itemId","quantity":$quantity}""", token)
}
