package dev.pokegame.shop

/**
 * Every Poké Ball of the game by its PokeAPI item name, in the order of the picker, also the ones
 * that are not sold (an admin can give any of them). The frontend keeps the full catalog in
 * `Minigames/CircleCatch/balls/ball-catalog.ts`; a test checks both agree.
 */
object BallCatalog {
    val BALLS: List<String> = listOf(
        "poke-ball", "great-ball", "ultra-ball", "master-ball", "safari-ball", "net-ball", "dive-ball",
        "nest-ball", "repeat-ball", "timer-ball", "luxury-ball", "premier-ball", "dusk-ball", "heal-ball",
        "quick-ball", "cherish-ball", "lure-ball", "level-ball", "moon-ball", "heavy-ball", "fast-ball",
        "friend-ball", "love-ball", "park-ball", "sport-ball", "dream-ball", "beast-ball", "lastrange-ball",
        "lapoke-ball", "lagreat-ball", "laultra-ball", "laheavy-ball", "laleaden-ball", "lagigaton-ball",
        "lafeather-ball", "lawing-ball", "lajet-ball", "laorigin-ball",
    )

    private val IDS = BALLS.toSet()

    /** Whether it is a ball of the game or a berry of the shop: what an admin can give or take */
    fun isGameItem(itemId: String) = itemId in IDS || isBerry(itemId)
}
