package dev.pokegame.pokedex

import dev.pokegame.battle.METRONOME_MOVES
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val BULBASAUR = 1
private const val CHARIZARD = 6
private const val MEW = 151

class MovesTest {
    /** The moves of items and double battles, disabled since before the 457 came */
    private val itemsAndDoubles =
        setOf("after-you", "ally-switch", "fling", "follow-me", "helping-hand", "rage-powder", "recycle", "switcheroo")

    @Test
    fun `the moves of the main games are there, named and described in both languages`() {
        assertEquals(847, Pokedex.moveIds.size)
        for (id in Pokedex.moveIds) {
            val move = Pokedex.move(id)
            listOf(move.name.es, move.name.en, move.description.es, move.description.en)
                .forEach { assertTrue(!it.isNullOrBlank(), id) }
        }
    }

    @Test
    fun `the 457 without rules are disabled, so nobody gets them`() {
        assertTrue(Pokedex.disabledMoves.containsAll(itemsAndDoubles))
        assertEquals(457, (Pokedex.disabledMoves - itemsAndDoubles).size)
        assertTrue(Pokedex.moveIds.containsAll(Pokedex.disabledMoves))
        assertTrue(METRONOME_MOVES.none { it in Pokedex.disabledMoves })
        for ((id) in Pokedex.species) {
            assertTrue((Pokedex.learnableMoves(id, MAX_LEVEL) intersect Pokedex.disabledMoves).isEmpty(), "$id")
            for (level in Pokedex.minLevel(id)..MAX_LEVEL) {
                assertTrue(Pokedex.movesAt(id, level).none { it in Pokedex.disabledMoves }, "$id at $level")
            }
        }
    }

    /** To enable one of these, its effect goes first in `scripts/move-effects.json` */
    @Test
    fun `a move whose effect is missing cannot be enabled`() {
        val missing = Pokedex.moveIds.filter { Pokedex.move(it).effectMissing }

        assertTrue(missing.isNotEmpty())
        assertEquals(emptyList(), missing.filter { it !in Pokedex.disabledMoves })
    }

    @Test
    fun `a species learns by level when it reaches it, and by TM, tutor or egg from the start`() {
        val young = Pokedex.learnableMoves(BULBASAUR, 5)

        assertTrue(young.containsAll(listOf("tackle", "vine-whip", "sludge-bomb", "synthesis", "petal-dance")))
        assertFalse("sleep-powder" in young)
        assertTrue("sleep-powder" in Pokedex.learnableMoves(BULBASAUR, 15))
        assertFalse("thunderbolt" in Pokedex.learnableMoves(BULBASAUR, MAX_LEVEL))
        // On evolving
        assertTrue("air-slash" in Pokedex.learnableMoves(CHARIZARD, Pokedex.minLevel(CHARIZARD)))
        assertTrue(Pokedex.learnableMoves(MEW, 5).size > 200)
    }

    @Test
    fun `what a species knows by its level can always be taught to it`() {
        for (species in Pokedex.species) {
            val start = Pokedex.minLevel(species.id)
            for (move in species.moves.filter { it.id !in Pokedex.disabledMoves }) {
                assertTrue(move.id in Pokedex.learnableMoves(species.id, maxOf(start, move.level)), "${species.name}: ${move.id}")
            }
        }
    }
}
