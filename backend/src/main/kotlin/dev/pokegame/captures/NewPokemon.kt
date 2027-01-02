package dev.pokegame.captures

import dev.pokegame.items.GlobalItem
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.HATCH_LEVEL
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.Serializable
import kotlin.random.Random

/** A Pokémon the server just generated, before it is anyone's copy. */
@Serializable
data class NewPokemon(
    val pokemonId: Int,
    val shiny: Boolean,
    val level: Int,
    val nature: String,
    val ability: String,
    val gender: String? = null,
    val moves: List<String>,
    val experience: Int = 0,
    val nickname: String? = null,
    val points: StatBlock = StatBlock(),
    /** Only told in a battle, where it is the one it came with */
    val heldItem: String? = null,
)

/**
 * What an admin may choose of a Pokémon to give; whatever is null is left as the game would
 * generate it. [moves] has 4 entries, each a move or null, and [points] 6 numbers in the order of
 * [StatBlock]. [heldItem], unlike the rest, may not come: see [addCopies].
 */
@Serializable
data class PokemonDetails(
    val experience: Int? = null,
    val gender: String? = null,
    val nickname: String? = null,
    val nature: String? = null,
    val ability: String? = null,
    val moves: List<String?>? = null,
    val points: List<Int>? = null,
    val heldItem: String? = null,
) {
    val isEmpty get() = this == PokemonDetails()
}

/** The level a Pokémon of that species is given at: raised to the lowest one of the species. */
fun givenLevel(pokemonId: Int, level: Int) = level.coerceIn(Pokedex.minLevel(pokemonId), MAX_LEVEL)

/**
 * The error code when [details] is not something the species admits at [level], or null. Codes:
 * INVALID_EXPERIENCE, INVALID_GENDER, INVALID_NICKNAME, INVALID_NATURE, INVALID_ABILITY,
 * INVALID_MOVE, INVALID_POINTS, INVALID_HELD_ITEM. There is only one of each item to hold that is not a
 * berry, so with one of them [quantity] is 1.
 */
fun PokemonDetails.errorCode(pokemonId: Int, level: Int, quantity: Long): String? {
    val species = Pokedex.species(pokemonId)
    val actual = givenLevel(pokemonId, level)
    val chosenMoves = moves?.filterNotNull()
    return when {
        experience != null && experience !in 0 until maxOf(1, Pokedex.experienceToNext(pokemonId, actual, 0)) ->
            "INVALID_EXPERIENCE"
        gender != null && gender !in gendersOf(species.genderRate) -> "INVALID_GENDER"
        nickname != null && !isValidNickname(nickname.trim()) -> "INVALID_NICKNAME"
        nature != null && Pokedex.natures.none { it.id == nature } -> "INVALID_NATURE"
        ability != null && species.abilities.none { it.id == ability } -> "INVALID_ABILITY"
        moves != null && (
            moves.size != 4 || chosenMoves!!.isEmpty() || chosenMoves.toSet().size != chosenMoves.size ||
                chosenMoves.any { it !in Pokedex.learnableMoves(pokemonId, actual) }
            ) -> "INVALID_MOVE"
        points != null && (
            points.size != 6 || points.any { it !in 0..MAX_POINTS_PER_STAT } || points.sum() > MAX_STAT_POINTS
            ) -> "INVALID_POINTS"
        heldItem != null && (
            HeldItemCatalog.item(heldItem) == null || GlobalItem.of(heldItem) != null ||
                (HeldItemCatalog.isObject(heldItem) && quantity != 1L)
            ) -> "INVALID_HELD_ITEM"
        else -> null
    }
}

private fun gendersOf(genderRate: Int) = when (genderRate) {
    in Int.MIN_VALUE..-1 -> emptyList()
    0 -> listOf("male")
    8 -> listOf("female")
    else -> listOf("male", "female")
}

/**
 * A Pokémon of that species at [level], raised to the lowest one of the species when it is below,
 * with its moves of that level and a random nature, ability (hidden ones as likely) and gender.
 */
fun newPokemon(
    pokemonId: Int,
    shiny: Boolean,
    level: Int,
    random: Random = Random.Default,
    details: PokemonDetails = PokemonDetails(),
): NewPokemon = pokemonAt(pokemonId, shiny, givenLevel(pokemonId, level), random, details)

/**
 * One that has just hatched: of level [HATCH_LEVEL], whatever the lowest one of its species is, with
 * the moves its species has at that level. What it inherits from its parents goes in [details].
 */
fun newHatchling(
    pokemonId: Int,
    shiny: Boolean,
    random: Random = Random.Default,
    details: PokemonDetails = PokemonDetails(),
): NewPokemon = pokemonAt(pokemonId, shiny, HATCH_LEVEL, random, details)

private fun pokemonAt(pokemonId: Int, shiny: Boolean, level: Int, random: Random, details: PokemonDetails): NewPokemon {
    val species = Pokedex.species(pokemonId)
    val gender = randomGender(pokemonId, random)
    return NewPokemon(
        pokemonId,
        shiny,
        level,
        details.nature ?: Pokedex.natures.random(random).id,
        details.ability ?: species.abilities.map { it.id }.distinct().random(random),
        details.gender ?: gender,
        details.moves?.filterNotNull() ?: Pokedex.movesAt(pokemonId, level),
        details.experience ?: 0,
        details.nickname?.trim()?.ifEmpty { null },
        details.points?.let { StatBlock(it[0], it[1], it[2], it[3], it[4], it[5]) } ?: StatBlock(),
    )
}

/** As likely as in its species; null when it has none */
fun randomGender(pokemonId: Int, random: Random = Random.Default): String? {
    val rate = Pokedex.species(pokemonId).genderRate
    return when {
        rate < 0 -> null
        random.nextInt(8) < rate -> "female"
        else -> "male"
    }
}
