package dev.pokegame.candy

import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.shop.changeItem
import dev.pokegame.shop.itemsOf

/** How the inventory keeps them; each one raises a Pokémon one level */
const val RARE_CANDY = "rare-candy"

/** What each new medal gives */
const val MEDAL_CANDIES = 2

/** Adds candies to those of the user, up to the most an item takes. Inside a transaction that holds the user only. */
fun giveCandies(userId: Long, quantity: Int) {
    changeItem(userId, RARE_CANDY, quantity, true)
}

/** How many the user has. Inside a transaction only. */
fun candiesOf(userId: Long): Int = itemsOf(userId)[RARE_CANDY] ?: 0

/** An evolution still ahead of a copy: being a [from], it turns into [pokemonId] once at [level] */
data class CandyEvolution(val copyId: Long, val level: Int, val from: Int, val pokemonId: Int)

/** The level each evolution by level of [species] comes at, none if it evolves some other way */
internal fun evolutionLevels(species: Int): List<Pair<Int, Int>> {
    val found = mutableMapOf<Int, Int>()
    for (level in 1..MAX_LEVEL) {
        Pokedex.evolutionsAt(species, level).forEach { found.putIfAbsent(it.id, level) }
    }
    return found.map { (id, level) -> level to id }
}

/** A [level] at which something [from] a species turns [into] another */
internal data class Ahead(val level: Int, val from: Int, val into: Int)

/**
 * Every evolution ahead of a [species] at [level], also those that come after another one. Each one happens going up
 * a level, so the next of the chain is at least one level later. [known] keeps the levels already worked out.
 */
internal fun evolutionsAhead(species: Int, level: Int, known: MutableMap<Int, List<Pair<Int, Int>>>): List<Ahead> =
    known.getOrPut(species) { evolutionLevels(species) }.flatMap { (needed, into) ->
        val at = maxOf(needed, level + 1)
        if (at > MAX_LEVEL) emptyList() else listOf(Ahead(at, species, into)) + evolutionsAhead(into, at, known)
    }
