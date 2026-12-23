package dev.pokegame.reputation

import dev.pokegame.wallet.Rarity

object ReputationConfig {
    const val MAX_LEVEL = 100

    /** The streak multiplier grows by 0.1 a capture, up to 5 (kept in tenths to avoid decimals) */
    const val MAX_MULTIPLIER_TENTHS = 50

    /** The levels where a rare item is chosen too, apart from the reward of the level */
    val RARE_CHOICE_LEVELS = setOf(30, 50, 70, 90)

    /** How many rare items there are to choose from */
    const val RARE_OPTIONS = 3

    val BASE_POINTS = mapOf(Rarity.COMMON to 10, Rarity.UNCOMMON to 25, Rarity.RARE to 50, Rarity.LEGENDARY to 100)
}

/** Where a user stands: [points] are inside [level]. */
data class ReputationState(val level: Int, val points: Int) {
    /** Points needed to pass to the next level; 0 at the last one */
    val next: Int get() = pointsToPass(level)
}

/** Points to pass from [level] to the next one: 100 + 10 per level after the first. */
fun pointsToPass(level: Int): Int = if (level >= ReputationConfig.MAX_LEVEL) 0 else 100 + 10 * (level - 1)

/**
 * Points of a capture: ceil(base * M), M = min(5, 1 + 0.1 * streak). [streak] is the one after the
 * capture, so the first capture of a streak (streak 1) already has x1.1.
 */
fun capturePoints(rarity: Rarity, streak: Int): Int {
    val multiplier = minOf(ReputationConfig.MAX_MULTIPLIER_TENTHS, 10 + streak.coerceAtLeast(0))
    return (ReputationConfig.BASE_POINTS.getValue(rarity) * multiplier + 9) / 10
}

/** The arcade pays a quarter of the story points, rounded up. */
fun arcadePoints(rarity: Rarity, streak: Int): Int = (capturePoints(rarity, streak) + 3) / 4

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
