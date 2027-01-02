package dev.pokegame.reputation

import dev.pokegame.candy.RARE_CANDY
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.shop.BallCatalog
import dev.pokegame.wallet.BerryConfig
import dev.pokegame.wallet.Limits
import dev.pokegame.workshop.WorkshopCatalog
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlin.math.roundToInt

@Serializable
data class RewardItem(val id: String, val quantity: Int)

@Serializable
data class RewardPokemon(val id: Int, val shiny: Boolean, val level: Int)

/** What one part of a level gives, as `rewards.json` writes it. */
@Serializable
data class RewardPackage(
    val items: List<RewardItem> = emptyList(),
    val money: Long = 0,
    val shinyTokens: Int = 0,
    val pokemon: List<RewardPokemon> = emptyList(),
) {
    val isEmpty get() = items.isEmpty() && money == 0L && shinyTokens == 0 && pokemon.isEmpty()

    operator fun plus(other: RewardPackage) = RewardPackage(
        (items + other.items).groupBy { it.id }.map { (id, same) -> RewardItem(id, same.sumOf { it.quantity }) },
        money + other.money,
        shinyTokens + other.shinyTokens,
        pokemon + other.pokemon,
    )
}

/** The normal [reward] of a level, held to its points budget, the extra of a [milestone] and its Rare [candies]. */
@Serializable
data class RewardLevel(
    val level: Int,
    val reward: RewardPackage? = null,
    val milestone: RewardPackage? = null,
    val candies: Int = 0,
) {
    /** Everything the level gives, all of it in one */
    val total: RewardPackage
        get() {
            val candy = if (candies > 0) listOf(RewardItem(RARE_CANDY, candies)) else emptyList()
            return (reward ?: RewardPackage()) + (milestone ?: RewardPackage()) + RewardPackage(candy)
        }
}

/** The points one unit is worth and the first level that may give it. */
@Serializable
data class RewardValue(val points: Int, val from: Int)

/** The points budget of the normal reward of [level]: round(8 + 0.7(L-1) + 0.008(L-1)^2). */
fun rewardBudget(level: Int): Int {
    val passed = level - 1
    return (8 + 0.7 * passed + 0.008 * passed * passed).roundToInt()
}

/**
 * The rewards of every level of reputation and the points that balance them, read from
 * `resources/reputation/rewards.json` so they can be tuned without touching the logic.
 */
@Serializable
data class RewardTable(
    val pokedollarsPerPoint: Int,
    val moneyFrom: Int,
    val shinyToken: RewardValue,
    val items: Map<String, RewardValue>,
    val levels: List<RewardLevel>,
) {
    fun level(level: Int): RewardLevel? = levels.getOrNull(level - 1)

    private fun validate() {
        require(levels.map { it.level } == (1..ReputationConfig.MAX_LEVEL).toList()) {
            "rewards must list the levels 1 to ${ReputationConfig.MAX_LEVEL} in order"
        }
        val known = (BallCatalog.BALLS + BerryConfig.BERRIES.map { it.id } + WorkshopCatalog.MATERIALS).toSet()
        val species = Pokedex.species.map { it.id }.toSet()
        for (level in levels) {
            val parts = listOfNotNull(level.reward, level.milestone)
            require(parts.isNotEmpty() && parts.none { it.isEmpty }) { "level ${level.level} has an empty reward" }
            require(level.candies in 0..Limits.MAX_ITEMS) { "level ${level.level} has an invalid number of candies" }
            for (part in parts) {
                require(part.items.all { it.id in known }) { "level ${level.level} has an unknown item" }
                require(part.items.all { it.quantity in 1..Limits.MAX_ITEMS }) {
                    "level ${level.level} has an invalid quantity"
                }
                require(part.money in 0..Limits.MAX_POKEDOLLARS && part.shinyTokens in 0..Limits.MAX_SHINY_TOKENS) {
                    "level ${level.level} has an invalid amount"
                }
                require(part.pokemon.all { it.id in species && it.level in 1..MAX_LEVEL }) {
                    "level ${level.level} has an invalid Pokémon"
                }
            }
        }
    }

    companion object {
        fun parse(json: String): RewardTable = Json.decodeFromString<RewardTable>(json).also { it.validate() }

        fun load(): RewardTable = parse(
            checkNotNull(RewardTable::class.java.getResourceAsStream("/reputation/rewards.json")) {
                "rewards.json is missing"
            }.use { it.readBytes().decodeToString() },
        )
    }
}
