package dev.pokegame.reputation

import dev.pokegame.wallet.Rarity
import kotlinx.serialization.Serializable

object ReputationConfig {
    const val MAX_LEVEL = 100

    /** What the reputation earned is multiplied by, from each streak on (in tenths to avoid decimals) */
    val TIERS = listOf(
        ReputationTier(0, 15),
        ReputationTier(3, 20),
        ReputationTier(6, 25),
        ReputationTier(10, 30),
        ReputationTier(20, 40),
    )

    /** The one of the captures grows by 0.1 a capture too, up to 5 (kept in tenths) */
    const val MAX_MULTIPLIER_TENTHS = 50

    /** The levels where a rare item is chosen too, apart from the reward of the level */
    val RARE_CHOICE_LEVELS = setOf(30, 50, 70, 90)

    val BASE_POINTS = mapOf(Rarity.COMMON to 10, Rarity.UNCOMMON to 25, Rarity.RARE to 50, Rarity.LEGENDARY to 100)
}

/** Where a user stands: [points] are inside [level]. */
data class ReputationState(val level: Int, val points: Int) {
    /** Points needed to pass to the next level; 0 at the last one */
    val next: Int get() = pointsToPass(level)
}

/** Points to pass from [level] to the next one: 100 + 10 per level after the first. */
fun pointsToPass(level: Int): Int = if (level >= ReputationConfig.MAX_LEVEL) 0 else 100 + 10 * (level - 1)

/** From a streak of [from] on, [multiplier] in tenths */
@Serializable
data class ReputationTier(val from: Int, val multiplier: Int)

/** The multiplier of the tier of that [streak], in tenths */
fun tierMultiplier(streak: Int): Int = ReputationConfig.TIERS.last { streak.coerceAtLeast(0) >= it.from }.multiplier

/**
 * What the points earned are multiplied by, [multiplier] in tenths, and the [streak] it comes from. [tierUp]
 * says that the win or capture that pays them is the one that reached the tier.
 */
@Serializable
data class ReputationBoost(val multiplier: Int, val streak: Int, val tierUp: Boolean)

/** That of a battle: the tier of [streak]. [raised] when the battle just won added one to it */
fun battleBoost(streak: Int, raised: Boolean = false): ReputationBoost = ReputationBoost(
    tierMultiplier(streak),
    streak,
    raised && streak > 0 && tierMultiplier(streak) > tierMultiplier(streak - 1),
)

/**
 * That of a capture, of the story or of the arcade: the greater of the tier and of min(5, 1 + 0.1 * streak),
 * never one times the other. [streak] is the one after the capture, and [raised] whether it added one.
 */
fun captureBoost(streak: Int, raised: Boolean = true): ReputationBoost {
    val growing = minOf(ReputationConfig.MAX_MULTIPLIER_TENTHS, 10 + streak.coerceAtLeast(0))
    val tier = battleBoost(streak, raised)
    return tier.copy(multiplier = maxOf(tier.multiplier, growing))
}

/**
 * The one place where the reputation earned is worked out, so what is shown is what is saved: [points] /
 * [divisor] times the multiplier, and [bonusPercent] more of that (the Fame of the shiny shop), rounded up once.
 * Without a [boost] nothing multiplies them.
 */
fun earnedReputation(points: Int, boost: ReputationBoost?, divisor: Int = 1, bonusPercent: Int = 0): Int {
    val exact = points.toLong() * (boost?.multiplier ?: 10) * (100 + bonusPercent)
    val by = divisor * 10L * 100
    return ((exact + by - 1) / by).toInt()
}

/** Points of a capture with that [boost] */
fun capturePoints(rarity: Rarity, boost: ReputationBoost, bonusPercent: Int = 0): Int =
    earnedReputation(ReputationConfig.BASE_POINTS.getValue(rarity), boost, bonusPercent = bonusPercent)

/** The arcade pays a quarter of the story points */
fun arcadePoints(rarity: Rarity, boost: ReputationBoost, bonusPercent: Int = 0): Int =
    earnedReputation(ReputationConfig.BASE_POINTS.getValue(rarity), boost, 4, bonusPercent)

/** Adds [gained] points. At the last level nothing is kept. */
fun addPoints(state: ReputationState, gained: Int): ReputationState {
    var level = state.level
    var points = state.points
    var remaining = gained.coerceAtLeast(0)
    while (remaining > 0 && level < ReputationConfig.MAX_LEVEL) {
        val missing = pointsToPass(level) - points
        if (remaining >= missing) {
            remaining -= missing
            level++
            points = 0
        } else {
            points += remaining
            remaining = 0
        }
    }
    return ReputationState(level, points)
}
