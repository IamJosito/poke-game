package dev.pokegame.captures

import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class WildGeneratorTest {
    @Test
    fun `the level cap grows with the reputation, from 5 to 75`() {
        val caps = listOf(1, 10, 11, 50, 99, 100).associateWith { wildLimits(it).levelCap }

        assertEquals(mapOf(1 to 5, 10 to 11, 11 to 12, 50 to 39, 99 to 74, 100 to 75), caps)
    }

    @Test
    fun `the rarity changes every 11 levels of reputation`() {
        val tiers = listOf(1, 11, 12, 44, 45, 88, 89, 100).associateWith { RARITY_TIERS.indexOf(wildLimits(it).tier) }

        assertEquals(mapOf(1 to 0, 11 to 0, 12 to 1, 44 to 3, 45 to 4, 88 to 7, 89 to 8, 100 to 8), tiers)
    }

    @Test
    fun `legendaries only show up from level 45 of reputation`() {
        assertEquals((1..44).map { 0 }, (1..44).map { wildLimits(it).tier.legendary })
        assertTrue((45..100).all { wildLimits(it).tier.legendary > 0 })
    }

    @Test
    fun `visitors have the first rarities and level 10`() {
        assertEquals(WildLimits(RARITY_TIERS.first(), 10), GUEST_WILD_LIMITS)
    }

    @Test
    fun `a wild Pokémon stays within the limits`() {
        val random = Random(1)
        for (reputationLevel in listOf(1, 50, 100)) {
            val limits = wildLimits(reputationLevel)
            repeat(300) {
                val wild = generateWild(limits, berries = emptyList(), random = random)

                assertTrue(wild.level in 2..limits.levelCap, "level ${wild.level} at reputation $reputationLevel")
                if (limits.tier.legendary == 0) assertTrue(rarityOf(wild.pokemonId) != Rarity.LEGENDARY)
            }
        }
    }

    @Test
    fun `those that evolve by happiness or a condition are met from the level they evolve at`() {
        val random = Random(3)
        fun met(level: Int) = List(20_000) { generateWild(wildLimits(100), emptyList(), random = random, level = level).pokemonId }.toSet()

        // Espeon, Honchkrow, Weavile, Tangrowth and Yanmega
        val evolved = setOf(196, 430, 461, 465, 469)
        assertEquals(emptySet(), met(24) intersect evolved)
        assertEquals(evolved, met(25) intersect evolved)
    }

    @Test
    fun `the legendaries of every generation come out, but not those already owned`() {
        val limits = wildLimits(100)
        val random = Random(5)
        fun met(owned: Set<Int>) = List(20_000) { generateWild(limits, emptyList(), owned, random = random).pokemonId }
            .filter { it in UNIQUE_POKEMON }.toSet()

        assertEquals(48, UNIQUE_POKEMON.size)
        assertEquals(UNIQUE_POKEMON, met(emptySet()))
        // Rayquaza, Phione, Arceus, Victini and Genesect
        val owned = setOf(384, 489, 493, 494, 649)
        assertEquals(UNIQUE_POKEMON - owned, met(owned))
        assertEquals(emptySet(), met(UNIQUE_POKEMON))
    }
}
