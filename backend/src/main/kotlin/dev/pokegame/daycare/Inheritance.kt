package dev.pokegame.daycare

import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.PokemonDetails
import dev.pokegame.captures.newHatchling
import dev.pokegame.pokedex.HATCH_LEVEL
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.Serializable
import kotlin.random.Random

/** A move of a hatchling that comes from the parent of that copy */
@Serializable
data class InheritedMove(val move: String, val copyId: Long)

/**
 * What will hatch from an egg, and which parent, by its copy, each trait comes from. [abilityFrom] is
 * null when the ability of the mother did not pass on.
 */
@Serializable
data class Hatchling(
    val pokemon: NewPokemon,
    val natureFrom: Long,
    val abilityFrom: Long?,
    val moves: List<InheritedMove>,
)

private const val PERCENT = 100

private fun Random.happens(percent: Int) = nextInt(PERCENT) < percent

/** What the egg of the two holds. They must be able to breed. */
fun breed(first: PokemonCopy, second: PokemonCopy, random: Random = Random.Default): Hatchling {
    val parents = first.asParent() to second.asParent()
    val species = offspring(parents.first, parents.second, random)
    // The mother, or the one that is not Ditto
    val main = if (eggSource(parents.first, parents.second) == parents.first) first else second
    val other = if (main === first) second else first

    val holders = listOf(main, other).filter { it.heldItem == DaycareRules.NATURE_ITEM }
    val natureSource = holders.ifEmpty { listOf(main, other) }.random(random)

    val (ability, passedOn) = inheritedAbility(main, species, random)

    val levelMoves = Pokedex.movesAt(species, HATCH_LEVEL)
    val eggMoves = Pokedex.eggMoves(species)
    val inherited = (main.moves + other.moves).distinct()
        .filter { it in eggMoves && it !in levelMoves }
        .take(DaycareRules.MAX_EGG_MOVES)

    val shiny = random.happens(DaycareRules.SHINY_CHANCES[listOf(main, other).count { it.shiny }])
    val details = PokemonDetails(
        nature = natureSource.nature,
        ability = ability,
        moves = (levelMoves + inherited).takeLast(DaycareRules.MAX_EGG_MOVES),
    )
    return Hatchling(
        newHatchling(species, shiny, random, details),
        natureSource.id,
        main.id.takeIf { passedOn },
        inherited.map { move -> InheritedMove(move, if (move in main.moves) main.id else other.id) },
    )
}

internal fun PokemonCopy.asParent() = Parent(pokemonId, gender)

/**
 * The ability of a hatchling of [species], in the slot of the one of [parent] as often as the rules say,
 * and whether it is the one that passed on.
 */
private fun inheritedAbility(parent: PokemonCopy, species: Int, random: Random): Pair<String, Boolean> {
    val own = Pokedex.species(parent.pokemonId).abilities
    val child = Pokedex.species(species).abilities
    val regular = child.filter { !it.hidden }.map { it.id }.distinct()
    if (own.any { it.id == parent.ability && it.hidden }) {
        val hidden = child.find { it.hidden }
        return if (hidden != null && random.happens(DaycareRules.HIDDEN_ABILITY_CHANCE)) {
            hidden.id to true
        } else {
            regular.random(random) to false
        }
    }
    val slot = own.filter { !it.hidden }.indexOfFirst { it.id == parent.ability }
    val same = regular.getOrNull(slot) ?: regular.first()
    val rest = regular - same
    return if (rest.isEmpty() || random.happens(DaycareRules.ABILITY_CHANCE)) {
        same to true
    } else {
        rest.random(random) to false
    }
}
