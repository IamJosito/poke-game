package dev.pokegame.shop

/**
 * The card styles, trainer sprites, themes and sound styles that cost something, with their price. The frontend keeps
 * the full catalogs (`frontend/src/app/Trainer/catalog`); the server has its own copy of the
 * prices so it never trusts the browser about them, and a test checks that both agree.
 * Whatever is not listed here is free, and every trainer can use it.
 */
object CosmeticCatalog {
    val CARD_STYLE_PRICES: Map<String, Long> = mapOf(
        "journal" to 2000,
        "passport" to 3000,
        "pixel" to 4000,
        "league-pass" to 5000,
        "hologram" to 6000,
        "collector" to 8000,
    )

    /** Every theme of the app, with its price; Kanto is the free one everybody wears at first */
    val THEMES: Map<String, Long> = linkedMapOf(
        "kanto" to 0,
        "lavender" to 3000,
        "forest" to 3000,
        "cerulean" to 4000,
        "cinnabar" to 4000,
        "league" to 10000,
        "fuchsia" to 4000,
        "saffron" to 4000,
        "safari" to 3000,
        "rocket" to 10000,
    )

    /** The themes that cost something */
    val THEME_PRICES: Map<String, Long> = THEMES.filterValues { it > 0 }

    /** Every pack of music and sounds, with its price; Aventura is the free one everybody starts with */
    val SOUND_STYLES: Map<String, Long> = linkedMapOf(
        "aventura" to 0,
        "calma" to 5000,
        "neon" to 5000,
    )

    /** The sound styles that cost something */
    val SOUND_STYLE_PRICES: Map<String, Long> = SOUND_STYLES.filterValues { it > 0 }

    val TRAINER_SPRITE_PRICES: Map<String, Long> = mapOf(
        "acerola" to 1000,
        "birch" to 1000,
        "brock" to 500,
        "cynthia" to 500,
        "diantha" to 1000,
        "elm" to 1000,
        "giovanni" to 500,
        "gladion" to 1000,
        "hop" to 1000,
        "kukui" to 1000,
        "lance" to 500,
        "leon" to 1000,
        "lillie" to 1000,
        "lusamine" to 1000,
        "lysandre" to 1000,
        "marnie" to 1000,
        "misty" to 500,
        "n" to 500,
        "oak" to 1000,
        "raihan" to 1000,
    )
}
