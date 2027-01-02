package dev.pokegame.daycare

import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random

// Who breeds with whom at the daycare, by the rules of the official games, and what hatches. The
// frontend has the same rule in `catalog/breeding.ts`, and both are checked against
// `catalog/breeding-cases.json`.

private const val PHIONE = 489
private const val MANAPHY = 490
private const val NO_EGGS = "no-eggs"

/** The species that share an egg: from either of them, any of the two may hatch */
private val SHARED_EGGS = listOf(
    // Nidoran♀ and Nidoran♂
    listOf(29, 32),
    // Volbeat and Illumise
    listOf(313, 314),
)

/** Cycles of the official games that are one battle of the egg */
private const val CYCLES_PER_BATTLE = 5

/** One of the couple, as far as breeding goes; [gender] is null when its species has none */
data class Parent(val pokemonId: Int, val gender: String?)

/** Why two Pokémon cannot breed, as the frontend names it in `code` */
enum class BreedingBlock(val code: String) {
    BABY("baby"),
    CANNOT_BREED("cannot-breed"),
    TWO_DITTO("two-ditto"),
    GENDERLESS("genderless"),
    SAME_GENDER("same-gender"),
    NO_COMMON_GROUP("no-common-group"),
}

/** Why that species breeds with nobody, or null when there is someone it can breed with */
fun speciesBlock(pokemonId: Int): BreedingBlock? {
    val species = Pokedex.species(pokemonId)
    return when {
        species.baby -> BreedingBlock.BABY
        NO_EGGS in species.eggGroups -> BreedingBlock.CANNOT_BREED
        else -> null
    }
}

/**
 * Why the two cannot breed, or null when they can: those of a common egg group that are male and
 * female, or any that breeds with a Ditto. One without gender only breeds with Ditto.
 */
fun breedingBlock(first: Parent, second: Parent): BreedingBlock? {
    val alone = listOfNotNull(speciesBlock(first.pokemonId), speciesBlock(second.pokemonId))
    val dittos = listOf(first, second).count { it.pokemonId == DaycareRules.DITTO }
    val groups = Pokedex.species(first.pokemonId).eggGroups
    return when {
        alone.isNotEmpty() -> alone.min()
        dittos == 2 -> BreedingBlock.TWO_DITTO
        dittos == 1 -> null
        first.gender == null || second.gender == null -> BreedingBlock.GENDERLESS
        first.gender == second.gender -> BreedingBlock.SAME_GENDER
        Pokedex.species(second.pokemonId).eggGroups.none { it in groups } -> BreedingBlock.NO_COMMON_GROUP
        else -> null
    }
}

/** The species [id] comes from, going back to the first one of its line */
private fun firstStage(id: Int): Int = Pokedex.species(id).evolution?.let { firstStage(it.from) } ?: id

/** The one of the two the egg takes after: the mother, or the one that is not Ditto */
fun eggSource(first: Parent, second: Parent): Parent = when {
    first.pokemonId == DaycareRules.DITTO -> second
    second.pokemonId == DaycareRules.DITTO -> first
    first.gender == "female" -> first
    else -> second
}

/**
 * The species that may hatch from the egg of the two, none when they cannot breed: the first stage of
 * the mother, or of the one that is not Ditto.
 */
fun offspringSpecies(first: Parent, second: Parent): List<Int> {
    if (breedingBlock(first, second) != null) {
        return emptyList()
    }
    val stage = firstStage(eggSource(first, second).pokemonId)
    // Manaphy lays Phione, which does not evolve into it
    return if (stage == MANAPHY) listOf(PHIONE) else SHARED_EGGS.find { stage in it } ?: listOf(stage)
}

/** The species of one egg of the two, which must be able to breed */
fun offspring(first: Parent, second: Parent, random: Random = Random.Default): Int =
    offspringSpecies(first, second).random(random)

/** The battles to win for the egg of that species to be ready to open */
fun hatchBattles(pokemonId: Int): Int = maxOf(1, Pokedex.species(pokemonId).hatchCounter / CYCLES_PER_BATTLE)
