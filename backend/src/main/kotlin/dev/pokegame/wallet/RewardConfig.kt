package dev.pokegame.wallet

/**
 * Every amount the game pays, in one place so it can be tuned without touching the logic.
 * Pokédollars unless the name says shiny tokens.
 */
object RewardConfig {
    /** A capture in the story mode, by the rarity of the species: the rarer, the more */
    val STORY_CAPTURE: Map<Rarity, Long> = mapOf(
        Rarity.COMMON to 300,
        Rarity.UNCOMMON to 900,
        Rarity.RARE to 1_800,
        Rarity.LEGENDARY to 3_000,
    )

    /** Paid once per species and user, the first time it is caught in the story mode */
    const val FIRST_CAPTURE_BONUS: Long = 500

    /** Shiny tokens for catching a shiny Pokémon, on top of what the capture pays */
    const val SHINY_TOKENS: Int = 1

    /** Releasing a copy pays nothing */
    const val RELEASE: Long = 0

    /** Each arcade capture pays this much as soon as it happens... */
    const val ARCADE_PER_CAPTURE: Long = 50

    /** ...up to this much in one game, however long it lasts. */
    const val ARCADE_MAX: Long = 500
}
