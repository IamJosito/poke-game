package dev.pokegame.shop

/**
 * The card styles and trainer sprites that cost something, with their price. The frontend keeps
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
