package dev.pokegame.captures

import dev.pokegame.pokedex.MIN_WILD_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.Species
import dev.pokegame.reputation.ReputationConfig
import dev.pokegame.wallet.Berry
import dev.pokegame.wallet.BerryEffect
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
import kotlin.random.Random

/** How likely each rarity is, out of 100 */
data class RarityTier(val common: Int, val uncommon: Int, val rare: Int, val legendary: Int) {
    fun weight(rarity: Rarity): Int = when (rarity) {
        Rarity.COMMON -> common
        Rarity.UNCOMMON -> uncommon
        Rarity.RARE -> rare
        Rarity.LEGENDARY -> legendary
    }
}

/** One every [LEVELS_PER_TIER] levels of reputation */
val RARITY_TIERS = listOf(
    RarityTier(78, 20, 2, 0),
    RarityTier(75, 20, 5, 0),
    RarityTier(70, 23, 7, 0),
    RarityTier(65, 25, 10, 0),
    RarityTier(60, 28, 10, 2),
    RarityTier(55, 28, 13, 4),
    RarityTier(50, 28, 16, 6),
    RarityTier(45, 28, 19, 8),
    RarityTier(40, 30, 20, 10),
)

private const val LEVELS_PER_TIER = 11

/** Wild Pokémon never show up above this level, whatever the reputation */
const val MAX_WILD_LEVEL = 75

private const val MIN_WILD_CAP = 5
private const val GUEST_WILD_CAP = 10

/** What a trainer can meet: the rarity odds and the highest level */
data class WildLimits(val tier: RarityTier, val levelCap: Int)

/** Visitors have no reputation */
val GUEST_WILD_LIMITS = WildLimits(RARITY_TIERS.first(), GUEST_WILD_CAP)

/** The limits of an account: the cap goes from 5 at level 1 to [MAX_WILD_LEVEL] at the last one. */
fun wildLimits(reputationLevel: Int): WildLimits {
    val gained = reputationLevel - 1
    val tier = RARITY_TIERS[minOf(RARITY_TIERS.lastIndex, gained / LEVELS_PER_TIER)]
    val cap = MIN_WILD_CAP + gained * (MAX_WILD_LEVEL - MIN_WILD_CAP) / (ReputationConfig.MAX_LEVEL - 1)
    return WildLimits(tier, minOf(MAX_WILD_LEVEL, cap))
}

/** How likely a wild Pokémon is to be shiny, and a starter too */
const val SHINY_CHANCE = 0.01

// The weights of the wild in `shared/Wallet/berries.json` of the frontend
private const val BERRY_SHINY_MULTIPLIER = 2
private const val BERRY_UNCOMMON_WEIGHT = 2
private const val BERRY_RARE_WEIGHT = 3
private const val BERRY_TYPE_WEIGHT = 4

/** How much likelier the species of the types of a place are */
const val LOCAL_WEIGHT = 2

/**
 * What a place does to who shows up in it: more of its [types] and, maybe, no [legendaries]. [zone] is the
 * id of the zone it is, which has its own lure.
 */
data class WildPlace(
    val types: List<String> = emptyList(),
    val legendaries: Boolean = true,
    val zone: String? = null,
) {
    fun weight(species: Species): Int = if (species.types.any { it in types }) LOCAL_WEIGHT else 1
}

/**
 * What the upgrades of a trainer change: the chance of a shiny one, how much likelier the species missing
 * from [ownedSpecies] are within their rarity, the type of the [lure] of the place and its weight, and how
 * many times likelier a legendary one and a held item are. [species] is the one the whistle calls.
 */
data class WildBoosts(
    val shinyChance: Double = SHINY_CHANCE,
    val missingWeight: Int = 1,
    val ownedSpecies: Set<Int> = emptySet(),
    val lure: String? = null,
    val lureWeight: Int = 1,
    val legendaryMultiplier: Int = 1,
    val itemMultiplier: Int = 1,
    val species: Int? = null,
)

/** A type of the place and that of the lure do not add up: either one makes the species likelier */
private fun typeWeight(species: Species, place: WildPlace, boosts: WildBoosts): Int = maxOf(
    place.weight(species),
    if (boosts.lure in species.types) boosts.lureWeight else 1,
)

/**
 * The same weights with the legendary ones exactly [multiplier] times as likely, and the others keeping
 * their proportions
 */
private fun likelierLegendaries(weights: Map<Rarity, Int>, multiplier: Int): Map<Rarity, Int> {
    val total = weights.values.sum()
    val legendary = weights[Rarity.LEGENDARY] ?: 0
    if (multiplier == 1 || legendary == 0 || legendary == total) return weights
    val wanted = minOf(legendary * multiplier, total)
    return weights.mapValues { (rarity, weight) ->
        if (rarity == Rarity.LEGENDARY) wanted * (total - legendary) else weight * (total - wanted)
    }
}

/**
 * A wild Pokémon within the [limits] of a trainer, never one of [excluded]. The limits pick the rarity,
 * a rarity berry of the [berries] working makes uncommon and rare ones likelier and each type berry favours its
 * type inside the rarity, each effect once however many berries there are. [alwaysShiny] skips the roll. With a [level] it is of that one, whatever the cap is, and
 * knows some move. The types of the [place] also count, on top of those of the berries, and so do the
 * [boosts] of the upgrades of the trainer; a shiny berry doubles the chance they leave.
 */
fun generateWild(
    limits: WildLimits,
    berries: List<Berry>,
    excluded: Set<Int> = emptySet(),
    alwaysShiny: Boolean = false,
    random: Random = Random.Default,
    level: Int? = null,
    place: WildPlace = WildPlace(),
    boosts: WildBoosts = WildBoosts(),
): NewPokemon {
    val tier = limits.tier
    val cap = level ?: limits.levelCap
    val byRarity = Pokedex.species
        .filter { it.id !in excluded && Pokedex.minLevel(it.id) <= cap }
        .filter { boosts.species == null || it.id == boosts.species }
        .filter { level == null || Pokedex.movesAt(it.id, level).isNotEmpty() }
        .groupBy { rarityOf(it.id) }
        .filterKeys { place.legendaries || it != Rarity.LEGENDARY }

    val rarer = berries.any { it.effect == BerryEffect.HIGHER_RARITY }
    val types = berries.filter { it.effect == BerryEffect.MORE_OF_A_TYPE }.mapNotNull { it.type }
    val weights = byRarity.keys.sorted().associateWith {
        val multiplier = when {
            rarer && it == Rarity.UNCOMMON -> BERRY_UNCOMMON_WEIGHT
            rarer && it == Rarity.RARE -> BERRY_RARE_WEIGHT
            else -> 1
        }
        tier.weight(it) * multiplier
    }
    val rarityWeights = likelierLegendaries(weights, boosts.legendaryMultiplier)
    // The whistle has already said who comes, whatever the odds of its rarity
    val rarity = if (boosts.species != null) {
        rarityWeights.keys.single()
    } else {
        rarityWeights.keys.toList().pick(random) { rarityWeights.getValue(it) }
    }
    val species = byRarity.getValue(rarity).pick(random) { candidate: Species ->
        val favoured = types.any { it in candidate.types }
        val missing = if (candidate.id in boosts.ownedSpecies) 1 else boosts.missingWeight
        (if (favoured) BERRY_TYPE_WEIGHT else 1) * typeWeight(candidate, place, boosts) * missing
    }

    val doubled = if (berries.any { it.effect == BerryEffect.MORE_SHINIES }) BERRY_SHINY_MULTIPLIER else 1
    val shiny = alwaysShiny || random.nextDouble() < boosts.shinyChance * doubled
    val lowest = maxOf(MIN_WILD_LEVEL, Pokedex.minLevel(species.id))
    return newPokemon(species.id, shiny, level ?: random.nextInt(lowest, cap + 1), random)
}

/** One of the list, each as likely as its [weight] says */
internal fun <T> List<T>.pick(random: Random, weight: (T) -> Int): T {
    var left = random.nextInt(sumOf(weight))
    return first {
        left -= weight(it)
        left < 0
    }
}
