package dev.pokegame.items

import dev.pokegame.prices.PriceKey
import dev.pokegame.prices.PriceKind
import dev.pokegame.prices.PriceList
import dev.pokegame.prices.PriceRepository
import dev.pokegame.prices.PriceType
import dev.pokegame.shop.itemsOf
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.changeWallet
import dev.pokegame.wallet.emptyWallet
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
    fun `a global item won, from a leader or a wild Pokemon, is enabled, and a repeated one pays as ever`() = withApi { source ->
        registerAndGetToken("ash")
        transaction(Database.connect(source)) {
            assertEquals(ItemGain("lucky-egg", null), gainItem(1, "lucky-egg", prices))
            assertEquals(ItemGain("amulet-coin", null), gainItem(1, "amulet-coin", prices))
            assertEquals(setOf(GlobalItem.LUCKY_EGG, GlobalItem.AMULET_COIN), enabledGlobalItems(1))

            assertEquals(ItemGain("lucky-egg", 5_000), gainItem(1, "lucky-egg", prices))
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
    fun `a repeated item pays half the price an admin set, rounded down, and a rare one the same as ever`() =
        withApi { source ->
            registerAndGetToken("ash")
            val database = Database.connect(source)
            val repository = PriceRepository(database)
            suspend fun pays(itemId: String): Long? {
                val now = repository.current()
                return transaction(database) {
                    gainItem(1, itemId, now)
                    // With room for the whole pay
                    emptyWallet(1)
                    gainItem(1, itemId, now).money
                }
            }
            assertEquals(2_000, pays("charcoal"))

            // The prices «Admin/Prices» tests in the frontend, which shows what is paid here
            for ((price, half) in listOf(4_321L to 2_160L, 1L to 0L, 999_999L to 499_999L)) {
                repository.set(1, PriceKey(PriceKind.HELD_ITEM, "charcoal"), PriceType.BUY, price)
                assertEquals(half, pays("charcoal"))
            }

            // Selling it back is something else, and a rare one has no price
            repository.set(1, PriceKey(PriceKind.HELD_ITEM, "leftovers"), PriceType.SELL, 5)
            assertEquals(10_000, pays("leftovers"))
        }

    @Test
    fun `something that cannot be held is an error`() = withApi { source ->
        registerAndGetToken("ash")

        assertFailsWith<IllegalArgumentException> {
            transaction(Database.connect(source)) { gainItem(1, "poke-ball", prices) }
        }
    }
}
