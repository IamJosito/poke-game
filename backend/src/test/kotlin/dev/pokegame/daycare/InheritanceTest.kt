package dev.pokegame.daycare

import dev.pokegame.captures.PokemonCopy
import dev.pokegame.pokedex.HATCH_LEVEL
import java.time.Instant
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

private const val CHARMANDER = 4
private const val CHARIZARD = 6
private const val PIDGEY = 16
private const val DITTO = 132
private const val EEVEE = 133
private const val GYARADOS = 130
private const val PHIONE = 489
private const val MANAPHY = 490

/** Every roll out of a hundred is [percent], and of every other choice the one at [pick], or the last one */
private class Rolls(private val percent: Int = 99, private val pick: Int = 0) : Random() {
    override fun nextBits(bitCount: Int) = 0

    override fun nextInt(until: Int) = if (until == 100) percent else minOf(pick, until - 1)
}

private fun parent(
    id: Long,
    pokemonId: Int,
    gender: String?,
    ability: String,
    nature: String = "hardy",
    moves: List<String> = emptyList(),
    shiny: Boolean = false,
    heldItem: String? = null,
) = PokemonCopy(
    id, pokemonId, Instant.EPOCH, 1, id.toInt(), level = 30, nature = nature, ability = ability, gender = gender,
    moves = moves, shiny = shiny, heldItem = heldItem,
)

private val mother = parent(1, CHARIZARD, "female", "blaze", "bold")
private val father = parent(2, GYARADOS, "male", "intimidate", "jolly")

class InheritanceTest {
    @Test
    fun `it hatches at level 1 as the first stage of the mother, with the nature of one of the two`() {
        val first = breed(father, mother, Rolls(pick = 0))
        assertEquals(CHARMANDER to HATCH_LEVEL, first.pokemon.pokemonId to first.pokemon.level)
        assertEquals("bold" to 1L, first.pokemon.nature to first.natureFrom)

        val second = breed(father, mother, Rolls(pick = 1))
        assertEquals("jolly" to 2L, second.pokemon.nature to second.natureFrom)
    }

    @Test
    fun `an Everstone passes on the nature of who holds it`() {
        val holder = father.copy(heldItem = "everstone")
        for (pick in 0..1) {
            val born = breed(mother, holder, Rolls(pick = pick))
            assertEquals("jolly" to 2L, born.pokemon.nature to born.natureFrom)
        }
        val both = breed(mother.copy(heldItem = "everstone"), holder, Rolls(pick = 1))
        assertEquals("jolly" to 2L, both.pokemon.nature to both.natureFrom)
    }

    @Test
    fun `the ability of the mother passes on 80 percent of the times, and 60 when it is hidden`() {
        val eevee = parent(1, EEVEE, "female", "adaptability")
        val ditto = parent(2, DITTO, null, "limber")
        fun born(mother: PokemonCopy, roll: Int) = breed(mother, ditto, Rolls(percent = roll)).let {
            it.pokemon.ability to it.abilityFrom
        }

        assertEquals("adaptability" to 1L, born(eevee, 79))
        assertEquals("run-away" to null, born(eevee, 80))
        val hidden = eevee.copy(ability = "anticipation")
        assertEquals("anticipation" to 1L, born(hidden, 59))
        assertEquals("run-away" to null, born(hidden, 60))
    }

    @Test
    fun `the ability keeps its slot in the hatchling, and one with no other takes it`() {
        assertEquals("blaze" to 1L, breed(mother, father, Rolls(percent = 99)).let { it.pokemon.ability to it.abilityFrom })
        // The hidden one of a Charizard is the hidden one of a Charmander
        val hidden = mother.copy(ability = "solar-power")
        assertEquals("solar-power", breed(hidden, father, Rolls(percent = 0)).pokemon.ability)
        val pidgeot = parent(1, 18, "female", "tangled-feet")
        val born = breed(pidgeot, parent(2, DITTO, null, "limber"), Rolls(percent = 0))
        assertEquals(PIDGEY to "tangled-feet", born.pokemon.pokemonId to born.pokemon.ability)
    }

    @Test
    fun `with Ditto the other one passes on species and ability, whatever its gender`() {
        val born = breed(parent(1, DITTO, null, "limber"), father, Rolls(percent = 0))
        assertEquals(129 to "swift-swim", born.pokemon.pokemonId to born.pokemon.ability)
        assertEquals(2L, born.abilityFrom)
    }

    @Test
    fun `the egg moves any of the two knows are born with it, up to four with those of its level`() {
        val none = breed(mother, father, Rolls())
        assertEquals(listOf("scratch", "growl") to emptyList<InheritedMove>(), none.pokemon.moves to none.moves)

        // Swift is no egg move of a Charmander
        val one = breed(mother.copy(moves = listOf("swift", "bite")), father.copy(moves = listOf("bite")), Rolls())
        assertEquals(listOf("scratch", "growl", "bite"), one.pokemon.moves)
        assertEquals(listOf(InheritedMove("bite", 1)), one.moves)

        val many = breed(
            mother.copy(moves = listOf("belly-drum", "bite", "ancient-power")),
            father.copy(moves = listOf("dragon-rush", "air-cutter")),
            Rolls(),
        )
        assertEquals(listOf("belly-drum", "bite", "ancient-power", "dragon-rush"), many.pokemon.moves)
        assertEquals(listOf(1L, 1L, 1L, 2L), many.moves.map { it.copyId })
    }

    @Test
    fun `shiny is 1, 2 or 4 percent by the shiny parents`() {
        val couples = listOf(
            (mother to father) to 1,
            (mother.copy(shiny = true) to father) to 2,
            (mother.copy(shiny = true) to father.copy(shiny = true)) to 4,
        )
        for ((couple, chance) in couples) {
            assertEquals(true, breed(couple.first, couple.second, Rolls(percent = chance - 1)).pokemon.shiny)
            assertEquals(false, breed(couple.first, couple.second, Rolls(percent = chance)).pokemon.shiny)
        }
    }

    @Test
    fun `Manaphy and Phione lay Phione`() {
        val born = breed(parent(1, MANAPHY, null, "hydration"), parent(2, DITTO, null, "limber"), Rolls())
        assertEquals(PHIONE, born.pokemon.pokemonId)
        assertNull(born.pokemon.gender)
    }
}
