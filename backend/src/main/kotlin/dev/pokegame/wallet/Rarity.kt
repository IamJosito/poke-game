package dev.pokegame.wallet

import dev.pokegame.pokedex.Pokedex

/** How rare a species is: the same split the minigames use to make it harder to catch. */
enum class Rarity { COMMON, UNCOMMON, RARE, LEGENDARY }

/**
 * Follows `temperOf` in the frontend (`Minigames/CircleCatch/temper.ts`): legendary ones apart,
 * a capture rate of 150 or more is common, of 60 or more uncommon, and the rest rare. Species that
 * are not in the game count as common. The server never trusts the browser about this.
 */
fun rarityOf(pokemonId: Int): Rarity {
    if (!Pokedex.has(pokemonId)) {
        return Rarity.COMMON
    }
    val species = Pokedex.species(pokemonId)
    return when {
        species.legendary -> Rarity.LEGENDARY
        species.captureRate >= 150 -> Rarity.COMMON
        species.captureRate >= 60 -> Rarity.UNCOMMON
        else -> Rarity.RARE
    }
}
