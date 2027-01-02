package dev.pokegame.gift

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import java.time.Instant
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Answers those numbers, in order, to whoever asks for one below a limit */
class Rolls(vararg rolls: Int) : Random() {
    private val left = ArrayDeque(rolls.toList())

    override fun nextBits(bitCount: Int) = 0

    override fun nextInt(until: Int): Int = left.removeFirstOrNull()?.also { check(it < until) } ?: 0
}

class DailyGiftTest {
    @Test
    fun `the roll decides the rarity by its odds`() {
        val rarities = listOf(0, 59, 60, 86, 87, 89, 90, 99).map { drawGift(Rolls(it)).rarity }

        assertEquals(
            listOf(
                GiftRarity.COMMON,
                GiftRarity.COMMON,
                GiftRarity.UNCOMMON,
                GiftRarity.UNCOMMON,
                GiftRarity.RARE,
                GiftRarity.RARE,
                GiftRarity.SPECIAL,
                GiftRarity.SPECIAL,
            ),
            rarities,
        )
        assertEquals(100, GIFT_ODDS.values.sum())
        assertEquals(listOf(60, 27, 3, 10), GiftRarity.entries.map(GIFT_ODDS::getValue))
        assertEquals("rare-candy", drawGift(Rolls(90)).itemId)
    }

    @Test
    fun `any item of the rarity can come, all alike`() {
        val uncommon = GIFT_POOL.getValue(ItemRarity.UNCOMMON)

        assertEquals(uncommon.last().id, drawGift(Rolls(60, uncommon.size - 1)).itemId)
        val random = Random(1)
        val drawn = List(40_000) { drawGift(random) }.groupingBy { it.itemId }.eachCount()
        assertEquals(GIFT_POOL.values.flatten().map { it.id }.toSet() + "rare-candy", drawn.keys)
    }

    @Test
    fun `the Lucky Egg and the Amulet Coin never come, and the rest of the catalog can`() {
        val pool = GIFT_POOL.values.flatten().map { it.id }

        assertEquals(HeldItemCatalog.ITEMS.map { it.id }.toSet() - setOf("lucky-egg", "amulet-coin"), pool.toSet())
        // A repeated one is paid by its price, so every one but the rare has it
        assertTrue(
            GIFT_POOL.values.flatten().all {
                it.rarity == ItemRarity.RARE || HeldItemCatalog.isBerry(it.id) || it.price != null
            },
        )
    }

    @Test
    fun `the day changes at midnight in Spain, in winter`() {
        assertEquals("2027-01-15", giftDay(Instant.parse("2027-01-15T22:59:59Z")).toString())
        assertEquals("2027-01-16", giftDay(Instant.parse("2027-01-15T23:00:00Z")).toString())
        assertEquals(1, secondsToNextGift(Instant.parse("2027-01-15T22:59:59.400Z")))
        assertEquals(24 * 3600, secondsToNextGift(Instant.parse("2027-01-15T23:00:00Z")))
    }

    @Test
    fun `the day changes at midnight in Spain, in summer`() {
        assertEquals("2027-07-15", giftDay(Instant.parse("2027-07-15T21:59:59Z")).toString())
        assertEquals("2027-07-16", giftDay(Instant.parse("2027-07-15T22:00:00Z")).toString())
        assertEquals(3600, secondsToNextGift(Instant.parse("2027-07-15T21:00:00Z")))
    }

    @Test
    fun `the days the clocks change are an hour shorter or longer`() {
        assertEquals(23 * 3600, secondsToNextGift(Instant.parse("2027-03-27T23:00:00Z")))
        assertEquals(25 * 3600, secondsToNextGift(Instant.parse("2027-10-30T22:00:00Z")))
    }
}
