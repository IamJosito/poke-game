package dev.pokegame.daycare

import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import java.io.File
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

private const val DITTO = 132

class BreedingTest {
    private fun frontend(name: String) =
        Json.parseToJsonElement(File("../frontend/src/app/catalog/$name.json").readText()).jsonObject

    private val shared = frontend("breeding-cases")

    private fun JsonObject.parent() =
        Parent(getValue("pokemonId").jsonPrimitive.int, getValue("gender").jsonPrimitive.contentOrNull)

    private fun species(filter: (Int) -> Boolean) = Pokedex.species.map { it.id }.filter(filter)

    @Test
    fun `the species that breed are those of the official games`() {
        val breeders = species { speciesBlock(it) == null && it != DITTO }
        assertEquals(552, breeders.count { Pokedex.species(it).genderRate >= 0 })
        assertEquals(29, breeders.count { Pokedex.species(it).genderRate < 0 })
        val babies = species { speciesBlock(it) == BreedingBlock.BABY }
        assertEquals(18, babies.size)
        val rest = species { speciesBlock(it) == BreedingBlock.CANNOT_BREED }
        val (legendaries, others) = rest.partition { Pokedex.species(it).legendary }
        assertEquals(46, legendaries.size)
        // Nidorina, Nidoqueen and Unown
        assertEquals(listOf(30, 31, 201), others)
        // Phione and Manaphy are the only legendary ones that breed
        assertEquals(listOf(489, 490), breeders.filter { Pokedex.species(it).legendary })
        assertNull(speciesBlock(DITTO))
    }

    @Test
    fun `each case of the file shared with the frontend`() {
        for (case in shared.getValue("cases").jsonArray.map { it.jsonObject }) {
            val name = case.getValue("name").jsonPrimitive.content
            val (first, second) = case.getValue("parents").jsonArray.map { it.jsonObject.parent() }
            val block = case.getValue("block").jsonPrimitive.contentOrNull
            val born = case.getValue("offspring").jsonArray.map { it.jsonPrimitive.int }
            assertEquals(block, breedingBlock(first, second)?.code, name)
            assertEquals(block, breedingBlock(second, first)?.code, name)
            assertEquals(born, offspringSpecies(first, second), name)
        }
    }

    @Test
    fun `every couple of any species and gender gets the same answer as in the frontend`() {
        val parents = Pokedex.species.flatMap { species ->
            listOf("male", "female", null).map { Parent(species.id, it) }
        }
        val couples = mutableMapOf<String, Int>()
        val born = mutableSetOf<Int>()
        var offspringSum = 0L
        for (first in parents) {
            for (second in parents) {
                val block = breedingBlock(first, second)
                couples.merge(block?.code ?: "breed", 1, Int::plus)
                if (block == null) {
                    for (id in offspringSpecies(first, second)) {
                        born += id
                        offspringSum += id
                    }
                }
            }
        }

        val expected = shared.getValue("everyCouple").jsonObject
        assertEquals(expected.getValue("couples").jsonObject.mapValues { it.value.jsonPrimitive.int }, couples)
        assertEquals(280, born.size)
        assertEquals(expected.getValue("born").jsonPrimitive.int, born.size)
        assertEquals(expected.getValue("offspringSum").jsonPrimitive.long, offspringSum)
    }

    @Test
    fun `an egg hatches one of the species of the couple`() {
        val mother = Parent(29, "female")
        val father = Parent(32, "male")
        val random = Random(1)

        assertEquals(setOf(29, 32), List(50) { offspring(mother, father, random) }.toSet())
        assertEquals(172, offspring(Parent(26, "female"), Parent(25, "male")))
    }

    @Test
    fun `an egg takes a fifth of the official cycles, in battles`() {
        val expected = shared.getValue("hatchBattles").jsonObject
        for ((id, battles) in expected) {
            assertEquals(battles.jsonPrimitive.int, hatchBattles(id.toInt()), id)
        }
        // Magikarp, Charmander and Dratini
        assertEquals(listOf(1, 4, 8), listOf(129, 4, 147).map(::hatchBattles))
        assertEquals(1, Pokedex.species.minOf { hatchBattles(it.id) })
    }

    @Test
    fun `the data of the frontend are those of the server`() {
        val data = frontend("breeding")
        assertEquals(Pokedex.species.size, data.size)
        for (species in Pokedex.species) {
            val own = data.getValue("${species.id}").jsonObject
            fun firstOf(id: Int): Int = Pokedex.species(id).evolution?.let { firstOf(it.from) } ?: id
            assertEquals(species.eggGroups, own.getValue("groups").jsonArray.map { it.jsonPrimitive.content }, species.name)
            assertEquals(species.hatchCounter, own.getValue("cycles").jsonPrimitive.int, species.name)
            assertEquals(species.baby, own["baby"]?.jsonPrimitive?.boolean ?: false, species.name)
            assertEquals(firstOf(species.id), own["first"]?.jsonPrimitive?.int ?: species.id, species.name)
        }
    }
}
