package dev.pokegame.captures

import dev.pokegame.battle.EVERSTONE
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random

/** What a Pokémon turns into on evolving, with the [ability] it has from then on */
data class Evolution(val into: Int, val ability: String)

/** The ability of [ability] in [from] once it is a [to]: the same one, or else the one in its slot */
internal fun evolvedAbility(ability: String, from: Int, to: Int): String {
    val after = Pokedex.species(to).abilities
    if (after.any { it.id == ability }) return ability
    val before = Pokedex.species(from).abilities
    val hidden = before.any { it.id == ability && it.hidden }
    val index = before.filter { !it.hidden }.indexOfFirst { it.id == ability }
    val slots = after.filter { it.hidden == hidden }
    return (slots.getOrNull(index) ?: slots.firstOrNull() ?: after.first()).id
}

/**
 * The evolution of a Pokémon that has just gone up to [level], or null: one step at a time, and none while
 * it holds an Everstone. Who has several, as Tyrogue or Eevee, gets any of them: what tells them apart in the
 * official games, like the time of the day, is not in this one.
 */
fun evolutionAt(pokemonId: Int, level: Int, ability: String, heldItem: String?, random: Random): Evolution? {
    // Without the stone it will do it the next time it goes up a level
    if (heldItem == EVERSTONE) return null
    val options = Pokedex.evolutionsAt(pokemonId, level)
    if (options.isEmpty()) return null
    val to = options.singleOrNull() ?: options.random(random)
    return Evolution(to.id, evolvedAbility(ability, pokemonId, to.id))
}
