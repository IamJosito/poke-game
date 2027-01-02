package dev.pokegame.challenge

import dev.pokegame.battle.Difficulty
import dev.pokegame.battle.equipped
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.MIN_WILD_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.Species
import dev.pokegame.tournament.lentPokemon
import dev.pokegame.tournament.soundAbilities
import kotlin.random.Random

/** How far below the level of the player the team may be; the ace, the last one, is [ACE_ABOVE] above it */
private const val BELOW = 2
private const val ACE_ABOVE = 1

/** The most power an attack of the team may have over its level, so that a low one has no strong attacks */
private const val POWER_OVER_LEVEL = 50

private fun usable(type: String, level: Int): List<Species> = Pokedex.species.filter {
    !it.legendary && type in it.types && Pokedex.minLevel(it.id) <= level && it.soundAbilities.isNotEmpty() &&
        Pokedex.movesAt(it.id, level).isNotEmpty()
}

/**
 * [size] Pokémon of [type] around [level], made as those lent for the tournament. None has stayed behind its
 * evolution and none is repeated, unless the type has too few at that level.
 */
fun challengeTeam(type: String, size: Int, playerLevel: Int, random: Random): List<NewPokemon> {
    // Nothing can be met below the lowest level of a wild one
    val level = playerLevel.coerceAtLeast(MIN_WILD_LEVEL)
    val usable = usable(type, level)
    val (grown, behind) = usable.partition { Pokedex.evolutionsAt(it.id, level).isEmpty() }
    val species = grown.shuffled(random) + behind.shuffled(random)
    val team = List(size) { index ->
        val own = if (index == size - 1) level + ACE_ABOVE else level - random.nextInt(BELOW + 1)
        val chosen = species[index % species.size]
        val final = own.coerceIn(maxOf(MIN_WILD_LEVEL, Pokedex.minLevel(chosen.id)), MAX_LEVEL)
        lentPokemon(chosen, final, random, maxPower = level + POWER_OVER_LEVEL)
    }
    return equipped(team, Difficulty.HARD, wild = false, random)
}
