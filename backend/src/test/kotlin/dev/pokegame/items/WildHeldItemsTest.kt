package dev.pokegame.items

import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class WildHeldItemsTest {
    /** What the species holds with each of the hundred results a roll can have */
    private fun outcomes(pokemonId: Int): Map<String?, Int> =
        (0 until 100).map { WildHeldItems.roll(pokemonId, Fixed(it)) }.groupingBy { it }.eachCount()

    @Test
    fun `Snorlax holds Leftovers 5 times out of 100`() {
        assertEquals(mapOf("leftovers" to 5, null to 95), outcomes(143))
    }

    @Test
    fun `one with two items holds one of them at most, each with its chance`() {
        assertEquals(
            listOf(WildHeldItem("quick-powder", 50), WildHeldItem("metal-powder", 5)).toSet(),
            WildHeldItems.BY_SPECIES[132]?.toSet(),
        )
        assertEquals(mapOf("quick-powder" to 50, "metal-powder" to 5, null to 45), outcomes(132))
    }

    @Test
    fun `one that holds nothing, or only what is not in the catalog, never has an item`() {
        // Bulbasaur has nothing in any game, and Clefairy only a Moon Stone
        assertEquals(mapOf<String?, Int>(null to 100), outcomes(1))
        assertEquals(mapOf<String?, Int>(null to 100), outcomes(35))
    }

    @Test
    fun `every item is in the catalog and the chances of a species fit in a roll`() {
        val species = Pokedex.species.map { it.id }.toSet()

        // Those of each generation: a new one only adds its own
        assertEquals(70, WildHeldItems.BY_SPECIES.keys.count { it <= 151 })
        assertEquals(35, WildHeldItems.BY_SPECIES.keys.count { it in 152..251 })
        assertEquals(listOf(WildHeldItem("never-melt-ice", 100)), WildHeldItems.BY_SPECIES[225])
        assertEquals(listOf(WildHeldItem("lucky-egg", 5)), WildHeldItems.BY_SPECIES[242])
        assertEquals(listOf(WildHeldItem("metal-coat", 5)), WildHeldItems.BY_SPECIES[208])
        for ((pokemonId, items) in WildHeldItems.BY_SPECIES) {
            assertTrue(pokemonId in species, "$pokemonId")
            assertTrue(items.isNotEmpty() && items.all { it.chance in 1..100 }, "$pokemonId")
            assertTrue(items.sumOf { it.chance } <= 100, "$pokemonId")
            for (item in items) assertTrue(HeldItemCatalog.item(item.id) != null, item.id)
        }
        assertNull(WildHeldItems.BY_SPECIES[1])
    }

    /** Every roll comes to [value] */
    private class Fixed(private val value: Int) : Random() {
        override fun nextBits(bitCount: Int) = value
        override fun nextInt(until: Int) = value
    }
}
