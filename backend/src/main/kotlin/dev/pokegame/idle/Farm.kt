package dev.pokegame.idle

import dev.pokegame.wallet.Rarity
import java.time.Duration
import java.time.Instant

/** The rules of the Apricorn farm. */
object Farm {
    /** The Apricorn of each tree, in the order of the slots. */
    val TREES: List<String> =
        listOf("red", "blue", "yellow", "green", "pink", "white", "black").map { "$it-apricorn" }

    const val MAX_WORKERS = 5

    /** How many Apricorns a tree gives. */
    val HARVEST = 2..5

    private const val BASE_SECONDS = 2700
    private const val MIN_SECONDS = 120

    private fun secondsSaved(rarity: Rarity) = when (rarity) {
        Rarity.COMMON -> 120
        Rarity.UNCOMMON -> 180
        Rarity.RARE -> 300
        Rarity.LEGENDARY -> 516
    }

    /** How long a tree takes to grow with those workers. */
    fun secondsPerTree(workers: List<Rarity>): Int =
        (BASE_SECONDS - workers.sumOf(::secondsSaved)).coerceAtLeast(MIN_SECONDS)

    /** Seconds until [readyAt], rounded up; 0 once it is ready. */
    fun secondsLeft(readyAt: Instant, now: Instant): Int =
        if (readyAt <= now) 0 else Duration.between(now, readyAt).plusNanos(999_999_999).seconds.toInt()

    /** When a tree still growing is ready after the duration changes from [before] to [after] seconds. */
    fun rescale(readyAt: Instant, now: Instant, before: Int, after: Int): Instant =
        now.plusMillis(Duration.between(now, readyAt).toMillis() * after / before)
}
