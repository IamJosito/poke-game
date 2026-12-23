package dev.pokegame.items

import dev.pokegame.prices.PriceList
import dev.pokegame.shop.itemsOf
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.changeWallet
import dev.pokegame.wallet.walletOf
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class ItemGainTest {
    private val prices = PriceList()

    @Test
    fun `a new item is given, and a repeated one pays half its price or 10000 when it is rare`() = withApi { source ->
        registerAndGetToken("ash")
        transaction(Database.connect(source)) {
            assertEquals(ItemGain("leftovers", null), gainItem(1, "leftovers", prices))
            assertEquals(ItemGain("fire-gem", null), gainItem(1, "fire-gem", prices))
            assertEquals(setOf("leftovers", "fire-gem"), ownedObjectsOf(1))
            assertEquals(0, walletOf(1).pokedollars)

            assertEquals(ItemGain("leftovers", 10_000), gainItem(1, "leftovers", prices))
            assertEquals(ItemGain("fire-gem", 1_500), gainItem(1, "fire-gem", prices))
            assertEquals(11_500, walletOf(1).pokedollars)
            assertEquals(setOf("leftovers", "fire-gem"), ownedObjectsOf(1))
        }
    }

    @Test
    fun `the berries pile up and never pay`() = withApi { source ->
        registerAndGetToken("ash")
        transaction(Database.connect(source)) {
            repeat(3) { assertEquals(ItemGain("oran-berry", null), gainItem(1, "oran-berry", prices)) }

            assertEquals(3, itemsOf(1)["oran-berry"])
            assertEquals(0, walletOf(1).pokedollars)
        }
    }

    @Test
    fun `tells what the wallet really took when it is almost full`() = withApi { source ->
        registerAndGetToken("ash")
        transaction(Database.connect(source)) {
            changeWallet(1, Currency.POKEDOLLARS, 999_000, true)
            gainItem(1, "life-orb", prices)

            assertEquals(ItemGain("life-orb", 999), gainItem(1, "life-orb", prices))
        }
    }

    @Test
    fun `half an odd price is rounded down`() {
        val item = checkNotNull(HeldItemCatalog.item("charcoal")).copy(price = 4_001)

        assertEquals(2_000, repeatedPay(item, prices))
    }

    @Test
    fun `something that cannot be held is an error`() = withApi { source ->
        registerAndGetToken("ash")

        assertFailsWith<IllegalArgumentException> {
            transaction(Database.connect(source)) { gainItem(1, "poke-ball", prices) }
        }
    }
}
