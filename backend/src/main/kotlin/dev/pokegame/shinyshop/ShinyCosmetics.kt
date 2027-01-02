package dev.pokegame.shinyshop

/**
 * What the upgrades that are only looks let the account wear. None of it is sold in the shop or given away: who may
 * use it is who has bought the upgrade, which is asked when it is chosen.
 */
object ShinyCosmetics {
    /** The upgrade of the iridescent theme and trainer card */
    const val IRIDESCENT_UPGRADE = "iridescent-style"

    /** The theme of the app, sent as `theme` */
    const val IRIDESCENT_THEME = "iridescent"

    /** The design of the trainer card, sent as `cardStyle` */
    const val IRIDESCENT_CARD = "iridescent"

    /** The upgrade of the Sparkle throw */
    const val SPARKLE_UPGRADE = "sparkle-throw"

    /** The throw effect, put on a ball in the Workshop. It pays no bonus */
    const val SPARKLE_EFFECT = "sparkle-throw"
}
