package dev.pokegame.pokedex

import dev.pokegame.battle.METRONOME_MOVES
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val BULBASAUR = 1
private const val IVYSAUR = 2
private const val VENUSAUR = 3
private const val CHARIZARD = 6
private const val PIKACHU = 25
private const val RAICHU = 26
private const val HITMONLEE = 106
private const val HITMONCHAN = 107
private const val VAPOREON = 134
private const val MEW = 151

class MovesTest {
    /** They do nothing one against one, but for Sketch, which nobody has until Smeargle comes */
    private val disabled = setOf(
        "after-you", "ally-switch", "aromatic-mist", "coaching", "dragon-cheer", "follow-me", "helping-hand", "hold-hands",
        "quash", "rage-powder", "sketch", "spotlight",
    )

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
    fun `those of double battles and Sketch are disabled, so nobody gets them`() {
        assertEquals(disabled, Pokedex.disabledMoves)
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
    fun `a species learns the egg moves of what it evolves from`() {
        assertTrue("petal-dance" in Pokedex.learnableMoves(IVYSAUR, Pokedex.minLevel(IVYSAUR)))
        assertTrue(Pokedex.learnableMoves(VENUSAUR, Pokedex.minLevel(VENUSAUR)).containsAll(listOf("petal-dance", "sludge")))
        // From Pichu, Tyrogue and Eevee; the first two are not in the game
        assertTrue(Pokedex.learnableMoves(PIKACHU, 5).containsAll(listOf("fake-out", "flail", "tickle")))
        assertTrue(Pokedex.learnableMoves(RAICHU, 5).containsAll(listOf("flail", "tickle")))
        for (hitmon in listOf(HITMONLEE, HITMONCHAN)) {
            assertTrue("rapid-spin" in Pokedex.learnableMoves(hitmon, 5), "$hitmon")
        }
        assertTrue("double-kick" in Pokedex.learnableMoves(VAPOREON, 5))
    }

    @Test
    fun `a species learns neither the egg moves of another line nor the moves of level of what it evolves from`() {
        assertFalse("flail" in Pokedex.learnableMoves(VENUSAUR, MAX_LEVEL))
        assertFalse("sludge" in Pokedex.learnableMoves(RAICHU, MAX_LEVEL))
        // Pikachu learns it by level, and Raichu in no way
        assertTrue("double-kick" in Pokedex.learnableMoves(PIKACHU, MAX_LEVEL))
        assertFalse("double-kick" in Pokedex.learnableMoves(RAICHU, MAX_LEVEL))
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

    @Test
    fun `no legendary evolves nor comes from evolving, as its copies are marked when they are made`() {
        val legendaries = Pokedex.species.filter { it.legendary }
        assertTrue(legendaries.map { it.id }.containsAll(listOf(144, 145, 146, 150, 151)))
        assertEquals(emptyList(), legendaries.filter { it.evolves || it.evolution != null }.map { it.name })
    }
}
