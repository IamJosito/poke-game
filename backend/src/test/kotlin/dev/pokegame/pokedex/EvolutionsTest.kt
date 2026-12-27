package dev.pokegame.pokedex

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

private const val PICHU = 172
private const val PIKACHU = 25
private const val RAICHU = 26
private const val EEVEE = 133
private const val TYROGUE = 236
private const val MURKROW = 198
private const val SNEASEL = 215
private const val SMEARGLE = 235

class EvolutionsTest {
    /** Each species that was in the game before its baby, with it */
    private val babies = mapOf(25 to 172, 35 to 173, 39 to 174, 106 to 236, 107 to 236, 124 to 238, 125 to 239, 126 to 240)

    private fun evolutionsOf(id: Int) = Pokedex.evolutionsOf(id).map { it.id }

    private fun evolutionsAt(id: Int, level: Int) = Pokedex.evolutionsAt(id, level).map { it.id }

    @Test
    fun `those that came before their baby keep the level they had without it`() {
        for ((id, baby) in babies) {
            assertEquals(baby, Pokedex.species(id).evolution?.from, "$id")
            assertEquals(MIN_WILD_LEVEL, Pokedex.minLevel(id), "$id")
            assertEquals(MIN_WILD_LEVEL, Pokedex.minLevel(baby), "$baby")
        }
        // And so do those they evolve into
        assertEquals(listOf(30, 30, 30), listOf(RAICHU, 36, 40).map(Pokedex::minLevel))
        // A baby of its own generation, or no baby at all, does count
        assertEquals(20, Pokedex.minLevel(237))
        assertEquals(12, Pokedex.minLevel(176))
        assertEquals(listOf(32, 12, 12, 12), listOf(169, 242, 196, 197).map(Pokedex::minLevel))
    }

    @Test
    fun `they also know the same moves as before at each level, with those of evolving from the first one`() {
        // Pikachu learns some on evolving, which a wild one of level 2 already has
        val onEvolving = Pokedex.species(PIKACHU).moves.filter { it.level == 0 }.map { it.id }
        val early = Pokedex.species(PIKACHU).moves.filter { it.level <= 2 }.map { it.id }
        assertTrue(early.containsAll(onEvolving))
        assertTrue(Pokedex.movesAt(PIKACHU, 2).all { it in early })
        for (id in babies.keys) {
            assertTrue(Pokedex.movesAt(id, MIN_WILD_LEVEL).isNotEmpty(), "$id")
        }
    }

    @Test
    fun `evolutions cross the generations and branch out`() {
        assertEquals(listOf(169), evolutionsOf(42))
        assertEquals(listOf(242), evolutionsOf(113))
        assertTrue(evolutionsOf(EEVEE).containsAll(listOf(134, 135, 136, 196, 197)))
        assertEquals(listOf(106, 107, 237), evolutionsOf(TYROGUE))
        assertEquals(listOf(80, 199), evolutionsOf(79))
        assertEquals(listOf(62, 186), evolutionsOf(61))
    }

    @Test
    fun `happiness is a level, ten above the lowest one of the species, and stones and trades are none`() {
        assertEquals(listOf(emptyList(), listOf(169)), listOf(31, 32).map { evolutionsAt(42, it) })
        assertEquals(listOf(emptyList(), listOf(242)), listOf(11, 12).map { evolutionsAt(113, it) })
        assertEquals(listOf(emptyList(), listOf(PIKACHU)), listOf(11, 12).map { evolutionsAt(PICHU, it) })
        assertEquals(listOf(emptyList(), listOf(196, 197)), listOf(11, 12).map { evolutionsAt(EEVEE, it) })
        assertEquals(listOf(emptyList(), listOf(106, 107, 237)), listOf(19, 20).map { evolutionsAt(TYROGUE, it) })
        assertEquals(listOf(emptyList(), listOf(80)), listOf(36, 37).map { evolutionsAt(79, it) })
        for (id in listOf(PIKACHU, 44, 61, 95, 117, 123, 137, 191)) {
            assertEquals(emptyList(), evolutionsAt(id, MAX_LEVEL), "$id")
        }
    }

    @Test
    fun `an evolution into a species that is not in the game is not offered`() {
        for (species in Pokedex.species) {
            assertTrue(Pokedex.evolutionsOf(species.id).all { Pokedex.has(it.id) }, species.name)
        }
        // Honchkrow and Weavile: the data tell that they evolve, and into what only once it is in the game
        for ((id, later) in listOf(MURKROW to 430, SNEASEL to 461)) {
            assertTrue(Pokedex.species(id).evolves)
            assertEquals(listOf(later).filter(Pokedex::has), evolutionsOf(id))
            assertEquals(Pokedex.has(later), evolutionsOf(id).isNotEmpty())
        }
    }

    @Test
    fun `every species has something to do at any level it can be met at`() {
        for (species in Pokedex.species) {
            assertTrue(Pokedex.movesAt(species.id, Pokedex.minLevel(species.id)).isNotEmpty(), species.name)
        }
    }

    @Test
    fun `Smeargle is taught any move, as Sketch keeps them for it, but those it can never keep`() {
        val moves = Pokedex.learnableMoves(SMEARGLE, MIN_WILD_LEVEL)

        assertTrue(moves.containsAll(listOf("spore", "aeroblast", "sacred-fire", "extreme-speed")))
        assertTrue(moves.none { it in setOf("sketch", "chatter", "dark-void", "revival-blessing") })
        assertEquals(listOf("tackle"), Pokedex.movesAt(SMEARGLE, 5))
        assertEquals(listOf("quick-attack", "swift", "headbutt", "body-slam"), Pokedex.movesAt(SMEARGLE, 50))
    }
}
