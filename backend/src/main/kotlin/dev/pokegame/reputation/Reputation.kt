package dev.pokegame.reputation

import dev.pokegame.wallet.Rarity

/** Gym medals every trainer has; there are no gyms yet, so none. */
const val MEDALS = 0

object ReputationConfig {
    const val MAX_LEVEL = 100

    /** A medal opens this many more levels; with none, the first levels are open */
    const val LEVELS_PER_MEDAL = 12

    /** Of the points earned while the level waits for a medal, this percent is kept */
    const val SAVED_PERCENT = 75

    /** The streak multiplier grows by 0.1 a capture, up to 5 (kept in tenths to avoid decimals) */
    const val MAX_MULTIPLIER_TENTHS = 50

    val BASE_POINTS = mapOf(Rarity.COMMON to 10, Rarity.UNCOMMON to 25, Rarity.RARE to 50, Rarity.LEGENDARY to 100)
}

/** Where a user stands: [points] are inside [level]; [saved] waits for a medal. */
data class ReputationState(val level: Int, val points: Int, val saved: Int, val locked: Boolean) {
    /** Points needed to pass to the next level; 0 at the last one */
    val next: Int get() = pointsToPass(level)
}

/** Points to pass from [level] to the next one: 100 + 10 per level after the first. */
fun pointsToPass(level: Int): Int = if (level >= ReputationConfig.MAX_LEVEL) 0 else 100 + 10 * (level - 1)

/** The highest level reachable with that many medals. */
fun levelCap(medals: Int): Int =
    minOf(ReputationConfig.MAX_LEVEL, ReputationConfig.LEVELS_PER_MEDAL * (medals + 1))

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

/**
 * Adds [gained] points. At the cap of the [medals] the level stays, and [keepPercent] of what is left
 * goes to saved (the rest is lost). At the last level nothing is kept.
 */
fun addPoints(state: ReputationState, gained: Int, medals: Int, keepPercent: Int = ReputationConfig.SAVED_PERCENT): ReputationState {
    val cap = levelCap(medals)
    var level = state.level
    var points = state.points
    var saved = state.saved
    var remaining = gained.coerceAtLeast(0)
    while (remaining > 0) {
        if (level >= cap) {
            if (level < ReputationConfig.MAX_LEVEL) saved += remaining * keepPercent / 100
            break
        }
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
    return stateOf(level, points, saved, medals)
}

/** Spends what was saved, now that the cap may have moved. Nothing saved is lost again. */
fun applySaved(state: ReputationState, medals: Int): ReputationState =
    addPoints(state.copy(saved = 0), state.saved, medals, keepPercent = 100)

fun stateOf(level: Int, points: Int, saved: Int, medals: Int) =
    ReputationState(level, points, saved, locked = level >= levelCap(medals) && level < ReputationConfig.MAX_LEVEL)
