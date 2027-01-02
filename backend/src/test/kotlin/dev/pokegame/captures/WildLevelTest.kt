package dev.pokegame.captures

import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class WildLevelTest {
    @Test
    fun `with a level asked for it is of that one, above the cap too, and knows some move`() {
        val limits = wildLimits(1)
        val random = Random(1)
        for (level in listOf(2, 5, 30, 100)) {
            val wild = List(200) { generateWild(limits, emptyList(), random = random, level = level) }
            assertEquals(setOf(level), wild.map { it.level }.toSet())
            assertTrue(wild.all { it.moves.isNotEmpty() && Pokedex.minLevel(it.pokemonId) <= level })
        }
    }
}
