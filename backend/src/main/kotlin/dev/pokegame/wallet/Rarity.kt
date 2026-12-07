package dev.pokegame.wallet

import dev.pokegame.captures.UNIQUE_POKEMON

/** How rare a species is: the same split the minigames use to make it harder to catch. */
enum class Rarity { COMMON, UNCOMMON, RARE, LEGENDARY }

/**
 * The capture rate of each first generation species in Pokédex order, as PokeAPI gives it. The
 * server keeps its own copy so it never trusts the browser about how rare a Pokémon is.
 */
internal val CAPTURE_RATES = intArrayOf(
    45, 45, 45, 45, 45, 45, 45, 45, 45, 255, 120, 45, 255, 120, 45,
    255, 120, 45, 255, 127, 255, 90, 255, 90, 190, 75, 255, 90, 235, 120,
    45, 235, 120, 45, 150, 25, 190, 75, 170, 50, 255, 90, 255, 120, 45,
    190, 75, 190, 75, 255, 50, 255, 90, 190, 75, 190, 75, 190, 75, 255,
    120, 45, 200, 100, 50, 180, 90, 45, 255, 120, 45, 190, 60, 255, 120,
    45, 190, 60, 190, 75, 190, 60, 45, 190, 45, 190, 75, 190, 75, 190,
    60, 190, 90, 45, 45, 190, 75, 225, 60, 190, 60, 90, 45, 190, 75,
    45, 45, 45, 190, 60, 120, 60, 30, 45, 45, 225, 75, 225, 60, 225,
    60, 45, 45, 45, 45, 45, 45, 45, 255, 45, 45, 35, 45, 45, 45,
    45, 45, 45, 45, 45, 45, 45, 25, 3, 3, 3, 45, 45, 45, 3,
    45,
)

/**
 * Follows `temperOf` in the frontend (`Minigames/CircleCatch/temper.ts`): legendary ones apart,
 * a rate of 150 or more is common, of 60 or more uncommon, and the rest rare. Species beyond the
 * first generation are not in the game, so they count as common.
 */
fun rarityOf(pokemonId: Int): Rarity {
    if (pokemonId in UNIQUE_POKEMON) {
        return Rarity.LEGENDARY
    }
    val rate = CAPTURE_RATES.getOrNull(pokemonId - 1) ?: return Rarity.COMMON
    return when {
        rate >= 150 -> Rarity.COMMON
        rate >= 60 -> Rarity.UNCOMMON
        else -> Rarity.RARE
    }
}
