package dev.pokegame.captures

import dev.pokegame.pokedex.MIN_WILD_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.Species
import dev.pokegame.wallet.Berry
import dev.pokegame.wallet.BerryEffect
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
import kotlin.random.Random

/** What the medals of a trainer allow: how likely each rarity is, out of 100, and the level cap. */
data class MedalTier(val common: Int, val uncommon: Int, val rare: Int, val legendary: Int, val levelCap: Int) {
    fun weight(rarity: Rarity): Int = when (rarity) {
        Rarity.COMMON -> common
        Rarity.UNCOMMON -> uncommon
        Rarity.RARE -> rare
        Rarity.LEGENDARY -> legendary
    }
}

/** From 0 to 8 medals */
val MEDAL_TIERS = listOf(
    MedalTier(78, 20, 2, 0, 10),
    MedalTier(75, 20, 5, 0, 20),
    MedalTier(70, 23, 7, 0, 30),
    MedalTier(65, 25, 10, 0, 40),
    MedalTier(60, 28, 10, 2, 50),
    MedalTier(55, 28, 13, 4, 60),
    MedalTier(50, 28, 16, 6, 70),
    MedalTier(45, 28, 19, 8, 80),
    MedalTier(40, 30, 20, 10, 100),
)

/** Wild Pokémon never show up above this level, whatever the medals */
const val MAX_WILD_LEVEL = 75

private const val SHINY_CHANCE = 0.01

// The weights of the wild in `shared/Wallet/berries.json` of the frontend
private const val BERRY_SHINY_CHANCE = 0.02
private const val BERRY_UNCOMMON_WEIGHT = 2
private const val BERRY_RARE_WEIGHT = 3
private const val BERRY_TYPE_WEIGHT = 4

/**
 * A wild Pokémon for a trainer with [medals], never one of [excluded]. The medals pick the rarity,
 * a rarity [berry] makes uncommon and rare ones likelier and a type berry favours its type inside
 * the rarity. [alwaysShiny] skips the roll.
 */
fun generateWild(
    medals: Int,
    berry: Berry?,
    excluded: Set<Int> = emptySet(),
    alwaysShiny: Boolean = false,
    random: Random = Random.Default,
): NewPokemon {
    val tier = MEDAL_TIERS[medals]
    val cap = minOf(tier.levelCap, MAX_WILD_LEVEL)
    val byRarity = Pokedex.species
        .filter { it.id !in excluded && Pokedex.minLevel(it.id) <= cap }
        .groupBy { rarityOf(it.id) }

    val rarer = berry?.effect == BerryEffect.HIGHER_RARITY
    val rarity = byRarity.keys.sorted().pick(random) {
        val multiplier = when {
            rarer && it == Rarity.UNCOMMON -> BERRY_UNCOMMON_WEIGHT
            rarer && it == Rarity.RARE -> BERRY_RARE_WEIGHT
            else -> 1
        }
        tier.weight(it) * multiplier
    }
    val species = byRarity.getValue(rarity).pick(random) { candidate: Species ->
        if (berry?.effect == BerryEffect.MORE_OF_A_TYPE && berry.type in candidate.types) BERRY_TYPE_WEIGHT else 1
    }

    val chance = if (berry?.effect == BerryEffect.MORE_SHINIES) BERRY_SHINY_CHANCE else SHINY_CHANCE
    val shiny = alwaysShiny || random.nextDouble() < chance
    val lowest = maxOf(MIN_WILD_LEVEL, Pokedex.minLevel(species.id))
    return newPokemon(species.id, shiny, random.nextInt(lowest, cap + 1), random)
}

/** One of the list, each as likely as its [weight] says */
private fun <T> List<T>.pick(random: Random, weight: (T) -> Int): T {
    var left = random.nextInt(sumOf(weight))
    return first {
        left -= weight(it)
        left < 0
    }
}
