package dev.pokegame.captures

import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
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
)

/**
 * A Pokémon of that species at [level], raised to the lowest one of the species when it is below,
 * with its moves of that level and a random nature, ability (hidden ones as likely) and gender.
 */
fun newPokemon(pokemonId: Int, shiny: Boolean, level: Int, random: Random = Random.Default): NewPokemon {
    val species = Pokedex.species(pokemonId)
    val actual = level.coerceIn(Pokedex.minLevel(pokemonId), MAX_LEVEL)
    val gender = when {
        species.genderRate < 0 -> null
        random.nextInt(8) < species.genderRate -> "female"
        else -> "male"
    }
    return NewPokemon(
        pokemonId,
        shiny,
        actual,
        Pokedex.natures.random(random).id,
        species.abilities.map { it.id }.distinct().random(random),
        gender,
        Pokedex.movesAt(pokemonId, actual),
    )
}
