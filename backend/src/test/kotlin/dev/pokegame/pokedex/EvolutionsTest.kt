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
    private val babies = mapOf(
        25 to 172, 35 to 173, 39 to 174, 106 to 236, 107 to 236, 124 to 238, 125 to 239, 126 to 240,
        // Azurill and Wynaut
        183 to 298, 202 to 360,
        // Budew, Chingling, Bonsly, Mime Jr., Happiny, Munchlax and Mantyke
        315 to 406, 358 to 433, 185 to 438, 122 to 439, 113 to 440, 143 to 446, 226 to 458,
    )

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
        assertEquals(listOf(32, 25, 25, 25), listOf(169, 242, 196, 197).map(Pokedex::minLevel))
        // Lucario came with Riolu, so it does need it; and Azumarill and Roserade follow those that keep theirs
        assertEquals(listOf(2, 12), listOf(447, 448).map(Pokedex::minLevel))
        assertEquals(listOf(18, 30), listOf(184, 407).map(Pokedex::minLevel))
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
        // Honchkrow, Weavile, Electivire, Magmortar, Rhyperior and Porygon-Z
        val later = mapOf(198 to 430, 215 to 461, 125 to 466, 126 to 467, 112 to 464, 233 to 474)
        for ((from, to) in later) assertEquals(listOf(to), evolutionsOf(from), "$from")
        assertEquals(listOf(134, 135, 136, 196, 197, 470, 471), evolutionsOf(EEVEE))
        // Phione hatches from Manaphy, and never becomes one
        assertEquals(emptyList(), evolutionsOf(489))
        assertEquals(MIN_WILD_LEVEL, Pokedex.minLevel(490))
    }

    @Test
    fun `who asks for something the game has not evolves as by happiness`() {
        // A place, a move, an item at some time of the day or somebody in the team, with the level each one does it at
        val conditions = listOf(
            Triple(82, 462, 40), Triple(299, 476, 25), Triple(108, 463, 25), Triple(114, 465, 25), Triple(190, 424, 25),
            Triple(193, 469, 25), Triple(221, 473, 43), Triple(438, 185, 12), Triple(439, 122, 12), Triple(207, 472, 25),
            Triple(215, 461, 25), Triple(MURKROW, 430, 25), Triple(440, 113, 12), Triple(458, 226, 12),
        )
        for ((from, to, level) in conditions) {
            assertEquals(listOf(emptyList(), listOf(to)), listOf(level - 1, level).map { evolutionsAt(from, it) }, "$from")
        }
        // Only by trade, as its beauty is not in the game either, and the one of each gender is left to luck
        assertEquals(emptyList(), evolutionsAt(349, MAX_LEVEL))
        assertEquals(listOf(emptyList(), listOf(413, 414)), listOf(19, 20).map { evolutionsAt(412, it) })
        assertEquals(listOf(266, 268), evolutionsAt(265, 7))
        // Any Combee does; Shedinja, Gallade and Froslass are only caught
        assertEquals(listOf(416), evolutionsAt(415, 21))
        assertEquals(listOf(291), evolutionsAt(290, MAX_LEVEL))
        assertEquals(listOf(282), evolutionsAt(281, MAX_LEVEL))
        assertEquals(listOf(362), evolutionsAt(361, MAX_LEVEL))
        // With a stone, all but Murkrow, which is above
        for (id in listOf(200, 176, 271, 274, 300, 315)) assertEquals(emptyList(), evolutionsAt(id, MAX_LEVEL), "$id")
    }

    @Test
    fun `happiness is a level, ten above the lowest one of the species but not before 25, and stones and trades are none`() {
        assertEquals(listOf(emptyList(), listOf(169)), listOf(31, 32).map { evolutionsAt(42, it) })
        assertEquals(listOf(emptyList(), listOf(242)), listOf(24, 25).map { evolutionsAt(113, it) })
        assertEquals(listOf(emptyList(), listOf(PIKACHU)), listOf(11, 12).map { evolutionsAt(PICHU, it) })
        assertEquals(listOf(emptyList(), listOf(196, 197, 470, 471)), listOf(24, 25).map { evolutionsAt(EEVEE, it) })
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
    fun `by happiness or a condition nobody but a baby evolves before level 25, nor is what comes of it met before`() {
        val evolved = Pokedex.species.filter { it.evolution?.trigger in setOf(EVOLVES_BY_HAPPINESS, EVOLVES_BY_CONDITION) }
        val (ofBabies, rest) = evolved.partition { Pokedex.species(it.evolution!!.from).baby }
        assertEquals(setOf(12), ofBabies.map { species -> (1..MAX_LEVEL).first { species in Pokedex.evolutionsAt(species.evolution!!.from, it) } }.toSet())
        for (species in rest) {
            val level = maxOf(25, Pokedex.minLevel(species.evolution!!.from) + 10)
            assertEquals(level, Pokedex.minLevel(species.id), species.name)
            assertEquals(level, (1..MAX_LEVEL).first { species in Pokedex.evolutionsAt(species.evolution!!.from, it) }, species.name)
        }
        // Lopunny, Swoobat and Leavanny
        assertEquals(listOf(25, 25, 30), listOf(428, 528, 542).map(Pokedex::minLevel))
    }

    @Test
    fun `only Nincada leaves something behind, and it is no evolution`() {
        assertEquals(listOf(290 to 292), Pokedex.species.mapNotNull { species -> Pokedex.shedBy(species.id)?.let { species.id to it.id } })
        assertEquals(30, Pokedex.minLevel(292))
    }

    @Test
    fun `those with several forms go by the name of the species`() {
        val names = mapOf(386 to "deoxys", 413 to "wormadam", 487 to "giratina", 492 to "shaymin", 550 to "basculin", 555 to "darmanitan", 641 to "tornadus")
        assertEquals(names, names.mapValues { Pokedex.species(it.key).name })
        assertEquals(listOf(50, 150, 50, 150, 50, 150), Pokedex.species(386).baseStats.run { listOf(hp, attack, defense, specialAttack, specialDefense, speed) })
    }

    @Test
    fun `there are 649 species, 48 of them legendary or mythical`() {
        assertEquals((1..649).toList(), Pokedex.species.map { it.id })
        val legendaries = Pokedex.species.filter { it.legendary }.map { it.id }
        assertEquals(listOf(5, 6, 10, 14, 13), listOf(1..151, 152..251, 252..386, 387..493, 494..649).map { gen -> legendaries.count { it in gen } })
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
