package dev.pokegame.captures

import dev.pokegame.items.WildHeldItems
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.wallet.BerryConfig
import dev.pokegame.wallet.BerryEffect
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** What the upgrades of the shiny shop change of the wild Pokémon, with the luck fixed */
class WildBoostsTest {
    private val safre = BerryConfig.BERRIES.single { it.effect == BerryEffect.MORE_SHINIES }

    /** Luck that always picks the first of a list and rolls [roll] */
    private class Fixed(private val roll: Double) : Random() {
        override fun nextBits(bitCount: Int) = 0

        override fun nextDouble() = roll
    }

    private fun shiny(roll: Double, boosts: WildBoosts = WildBoosts(), berry: dev.pokegame.wallet.Berry? = null) =
        generateWild(wildLimits(1), listOfNotNull(berry), random = Fixed(roll), boosts = boosts).shiny

    @Test
    fun `the shiny chance is that of the boosts, and the berry doubles whatever it is`() {
        // Without anything, 1 out of 100
        assertTrue(shiny(0.0099))
        assertFalse(shiny(0.01))
        assertTrue(shiny(0.0199, berry = safre))
        assertFalse(shiny(0.02, berry = safre))
        // The charm, 5
        val charm = WildBoosts(shinyChance = 0.05)
        assertTrue(shiny(0.0499, charm))
        assertFalse(shiny(0.05, charm))
        // The charm and a full chain, 10, and 20 with the berry
        val all = WildBoosts(shinyChance = 0.10)
        assertTrue(shiny(0.0999, all))
        assertFalse(shiny(0.10, all))
        assertTrue(shiny(0.1999, all, safre))
        assertFalse(shiny(0.20, all, safre))
    }

    private fun met(boosts: WildBoosts = WildBoosts(), place: WildPlace = WildPlace(), level: Int? = null): List<Int> {
        val random = Random(11)
        return List(SAMPLES) { generateWild(wildLimits(100), emptyList(), random = random, boosts = boosts, place = place, level = level).pokemonId }
    }

    private fun List<Int>.shareOf(predicate: (Int) -> Boolean) = count(predicate).toDouble() / size

    @Test
    fun `the radar brings more of the missing ones within their rarity, without changing the rarities`() {
        val commons = Pokedex.species.map { it.id }.filter { rarityOf(it) == Rarity.COMMON }
        val owned = Pokedex.species.map { it.id }.toSet() - commons.take(commons.size / 2).toSet() - UNIQUE_POKEMON
        val missing = { id: Int -> id in commons && id !in owned }
        val radar = WildBoosts(missingWeight = 2, ownedSpecies = owned)

        val without = met(WildBoosts(ownedSpecies = owned))
        val with = met(radar)

        for (rarity in Rarity.entries) {
            assertEquals(without.shareOf { rarityOf(it) == rarity }, with.shareOf { rarityOf(it) == rarity }, 0.01)
        }
        val ratio = with.count(missing).toDouble() / with.count { rarityOf(it) == Rarity.COMMON }
        val before = without.count(missing).toDouble() / without.count { rarityOf(it) == Rarity.COMMON }
        // Half of them weighing double are two thirds of the weight instead of half
        assertEquals(2 * before / (1 + before), ratio, 0.02)
    }

    @Test
    fun `the trail doubles the chance of a legendary one, and nothing where none comes out`() {
        val legendary = { id: Int -> rarityOf(id) == Rarity.LEGENDARY }
        val trail = WildBoosts(legendaryMultiplier = 2)

        assertEquals(0.10, met().shareOf(legendary), 0.01)
        assertEquals(0.20, met(trail).shareOf(legendary), 0.01)
        assertEquals(0.0, met(trail, WildPlace(legendaries = false)).shareOf(legendary))
        // Those already owned still do not come out
        val random = Random(2)
        val owned = UNIQUE_POKEMON
        assertTrue(List(2_000) { generateWild(wildLimits(100), emptyList(), owned, random = random, boosts = trail).pokemonId }.none { it in owned })
    }

    @Test
    fun `a lure favours one more type, without adding up with those of the place`() {
        val place = WildPlace(listOf("water"), legendaries = false)
        val lure = WildBoosts(lure = "dragon", lureWeight = 2)
        val dragon = { id: Int -> "dragon" in Pokedex.species(id).types }

        val without = met(place = place).shareOf(dragon)
        val with = met(lure, place).shareOf(dragon)

        assertTrue(with > without * 1.6, "$with of $without")
        // A lure of a type the place already has changes nothing
        assertEquals(met(place = place), met(WildBoosts(lure = "water", lureWeight = 2), place))
    }

    @Test
    fun `the whistle brings the species asked for, at the level asked for`() {
        val wild = generateWild(wildLimits(1), emptyList(), random = Random(1), level = 20, boosts = WildBoosts(species = 25))

        assertEquals(25 to 20, wild.pokemonId to wild.level)
    }

    @Test
    fun `the magnet doubles the chance of holding an item`() {
        // A Butterfree holds the silver powder 5 times out of 100
        class Roll(val value: Int) : Random() {
            var asked = 0

            override fun nextBits(bitCount: Int) = 0

            override fun nextInt(until: Int): Int {
                asked = until
                return value
            }
        }
        assertNull(WildHeldItems.roll(12, Roll(5)))
        assertEquals("silver-powder", WildHeldItems.roll(12, Roll(5), 2))
        assertNull(WildHeldItems.roll(12, Roll(10), 2))
        // Past 100 out of 100 it always holds one
        val full = Roll(0)
        assertEquals("oran-berry", WildHeldItems.roll(26, full, 2))
        assertTrue(full.asked >= 100)
    }

    private companion object {
        const val SAMPLES = 40_000
    }
}
