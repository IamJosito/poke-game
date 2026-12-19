package dev.pokegame.shop

/**
 * The throw effects of the Poké Balls. There is one per ball of [BallCatalog] and its id is the id
 * of the ball. The effect of the basic ball is everybody's by default; the rest are bought once in
 * the shop (the ones of level 0 for nothing) and then put on any ball from the Workshop. The
 * frontend keeps the same list in `Shop/ball-effects.json`; a test checks both agree.
 */
object BallEffects {
    const val DEFAULT = ShopConfig.BASIC_BALL

    /** The level (0 to 3) of each effect, in the order of the balls */
    val LEVELS: Map<String, Int> = linkedMapOf(
        "poke-ball" to 0, "great-ball" to 0, "ultra-ball" to 2, "master-ball" to 3, "safari-ball" to 1,
        "net-ball" to 2, "dive-ball" to 1, "nest-ball" to 1, "repeat-ball" to 2, "timer-ball" to 0,
        "luxury-ball" to 1, "premier-ball" to 0, "dusk-ball" to 2, "heal-ball" to 1, "quick-ball" to 1,
        "cherish-ball" to 1, "lure-ball" to 1, "level-ball" to 2, "moon-ball" to 2, "heavy-ball" to 1,
        "fast-ball" to 1, "friend-ball" to 0, "love-ball" to 3, "park-ball" to 1, "sport-ball" to 2,
        "dream-ball" to 1, "beast-ball" to 3, "lastrange-ball" to 3, "lapoke-ball" to 0, "lagreat-ball" to 0,
        "laultra-ball" to 2, "laheavy-ball" to 1, "laleaden-ball" to 1, "lagigaton-ball" to 1,
        "lafeather-ball" to 1, "lawing-ball" to 2, "lajet-ball" to 1, "laorigin-ball" to 3,
    )

    fun exists(id: String) = id in LEVELS

    /** What the effect costs, or null for the default one and for ids that are not effects */
    fun price(id: String): Long? = if (id == DEFAULT) null else LEVELS[id]?.let { ShopConfig.EFFECT_PRICES[it] }

    /** The percent a level adds to the pay of a capture */
    fun bonusPercent(level: Int): Int = ShopConfig.EFFECT_BONUS_PERCENT[level] ?: 0

    /** Whether the user can use the effect: the default one, or one they bought or got */
    fun usable(id: String, cosmetics: Set<String>) =
        exists(id) && (id == DEFAULT || cosmeticKey(ItemKind.EFFECT, id) in cosmetics)

    /** What an effect equipped adds to [base] pokédollars: the percent of it, rounded */
    fun bonus(effectId: String, base: Long): Long =
        Math.round(base * bonusPercent(LEVELS[effectId] ?: 0) / 100.0)
}
