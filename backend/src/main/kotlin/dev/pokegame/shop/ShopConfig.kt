package dev.pokegame.shop

import dev.pokegame.candy.RARE_CANDY

/**
 * What the shop sells and the Poké Balls the game gives away, in one place so it can be tuned
 * without touching the logic. Prices in pokédollars.
 */
object ShopConfig {
    /** The Poké Balls on sale, by their PokeAPI item name. No other ball is sold. */
    val BALL_PRICES: Map<String, Long> = linkedMapOf(
        "poke-ball" to 200,
        "heal-ball" to 300,
        "great-ball" to 600,
        "ultra-ball" to 800,
        "repeat-ball" to 1_000,
        "dive-ball" to 1_000,
        "net-ball" to 1_000,
        "nest-ball" to 1_000,
        "dusk-ball" to 1_000,
        "timer-ball" to 1_000,
        "luxury-ball" to 3_000,
    )

    /** The items on sale that are used up */
    val ITEM_PRICES: Map<String, Long> = linkedMapOf(RARE_CANDY to 1_000)

    /** The basic ball: the one of the starter pack and of the rescue */
    const val BASIC_BALL = "poke-ball"

    /** A trainer with no ball left gets one basic ball, at most this many times a day */
    const val RESCUE_BALLS_PER_DAY = 5

    /** For each this many balls of any kind in one purchase... */
    const val BALLS_FOR_A_GIFT = 10

    /** ...this ball comes as a gift, which is not sold */
    const val GIFT_BALL = "premier-ball"

    /** The most units of one ball a purchase takes, and the most lines a cart has: room for one of each item to hold */
    const val MAX_QUANTITY = 999
    const val MAX_CART_LINES = 300

    /** What a throw effect costs by level (0 is free, "got" at no price), in pokédollars */
    val EFFECT_PRICES: Map<Int, Long> = linkedMapOf(0 to 0L, 1 to 6_000L, 2 to 15_000L, 3 to 30_000L)

    /** The percent of a capture's pay that a throw effect adds, by level */
    val EFFECT_BONUS_PERCENT: Map<Int, Int> = linkedMapOf(0 to 0, 1 to 25, 2 to 50, 3 to 75)
}
