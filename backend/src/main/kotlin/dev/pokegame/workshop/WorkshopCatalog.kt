package dev.pokegame.workshop

import dev.pokegame.items.GlobalItem

/**
 * How one item, a ball or another one, is crafted: the nine slots of the table by rows, null when
 * empty, and the [yield] units each craft gives.
 */
data class Recipe(val item: String, val yield: Int, val grid: List<String?>)

/** Most recipes use only the centre and the slots next to it. */
private fun cross(ball: String, top: String, left: String, center: String, right: String, bottom: String) =
    Recipe(ball, 4, listOf(null, top, null, left, center, right, null, bottom, null))

private const val RED = "red-apricorn"
private const val BLUE = "blue-apricorn"
private const val YELLOW = "yellow-apricorn"
private const val GREEN = "green-apricorn"
private const val PINK = "pink-apricorn"
private const val WHITE = "white-apricorn"
private const val BLACK = "black-apricorn"
private const val COPPER = "copper"
private const val IRON = "iron"
private const val GOLD = "gold"
private const val DIAMOND = "diamond"
private const val ESSENCE = "legendary-essence"
private const val FRAGMENT = "resonant-fragment"
private const val TUMBLESTONE = "tumblestone"
private const val BLACK_TUMBLESTONE = "black-tumblestone"
private const val SKY_TUMBLESTONE = "sky-tumblestone"

/**
 * The materials and recipes of the Workshop. The frontend keeps the same ones in
 * `Workshop/workshop-catalog.json`; a test checks both agree.
 */
object WorkshopCatalog {
    val MATERIALS: List<String> = listOf(
        RED, BLUE, YELLOW, GREEN, PINK, WHITE, BLACK, COPPER, IRON, GOLD, DIAMOND, ESSENCE, FRAGMENT,
        TUMBLESTONE, BLACK_TUMBLESTONE, SKY_TUMBLESTONE,
    )

    /** The recipe everybody has from the start */
    const val STARTING_RECIPE = "poke-ball"

    val RECIPES: List<Recipe> = listOf(
        Recipe("master-ball", 1, listOf(GOLD, DIAMOND, GOLD, IRON, ESSENCE, IRON, COPPER, COPPER, COPPER)),
        cross("ultra-ball", BLACK, YELLOW, GOLD, YELLOW, BLACK),
        cross("great-ball", BLUE, RED, IRON, RED, BLUE),
        cross("poke-ball", RED, RED, COPPER, RED, RED),
        cross("safari-ball", YELLOW, GREEN, COPPER, GREEN, WHITE),
        cross("net-ball", BLACK, BLUE, IRON, BLUE, WHITE),
        cross("dive-ball", WHITE, BLUE, IRON, BLUE, BLUE),
        cross("nest-ball", GREEN, YELLOW, IRON, YELLOW, GREEN),
        cross("repeat-ball", BLACK, RED, GOLD, RED, YELLOW),
        cross("timer-ball", RED, WHITE, GOLD, WHITE, BLACK),
        cross("luxury-ball", BLACK, WHITE, GOLD, RED, BLACK),
        cross("premier-ball", WHITE, WHITE, COPPER, WHITE, WHITE),
        cross("dusk-ball", GREEN, BLACK, GOLD, BLACK, GREEN),
        cross("heal-ball", PINK, WHITE, COPPER, WHITE, PINK),
        cross("quick-ball", BLUE, YELLOW, GOLD, YELLOW, BLUE),
        cross("lure-ball", RED, BLUE, IRON, BLUE, GREEN),
        cross("level-ball", BLACK, PINK, IRON, PINK, RED),
        cross("moon-ball", YELLOW, BLUE, IRON, BLACK, YELLOW),
        cross("heavy-ball", BLACK, BLUE, IRON, BLUE, BLACK),
        cross("fast-ball", RED, YELLOW, IRON, YELLOW, WHITE),
        cross("friend-ball", YELLOW, GREEN, IRON, GREEN, RED),
        cross("love-ball", WHITE, PINK, GOLD, PINK, PINK),
        cross("park-ball", RED, GREEN, IRON, GREEN, GREEN),
        cross("sport-ball", WHITE, RED, IRON, RED, RED),
        cross("dream-ball", RED, PINK, DIAMOND, PINK, BLUE),
        Recipe("beast-ball", 8, listOf(GOLD, FRAGMENT, GOLD, FRAGMENT, DIAMOND, FRAGMENT, GOLD, FRAGMENT, GOLD)),
        cross("lapoke-ball", RED, TUMBLESTONE, COPPER, TUMBLESTONE, RED),
        cross("lagreat-ball", RED, TUMBLESTONE, IRON, TUMBLESTONE, BLUE),
        cross("laultra-ball", YELLOW, TUMBLESTONE, GOLD, TUMBLESTONE, BLACK),
        cross("laheavy-ball", BLACK, BLACK_TUMBLESTONE, IRON, BLACK_TUMBLESTONE, BLACK),
        cross("laleaden-ball", BLACK, BLACK_TUMBLESTONE, GOLD, BLACK_TUMBLESTONE, BLACK),
        cross("lagigaton-ball", BLACK, BLACK_TUMBLESTONE, DIAMOND, BLACK_TUMBLESTONE, BLACK),
        cross("lafeather-ball", BLUE, SKY_TUMBLESTONE, COPPER, SKY_TUMBLESTONE, WHITE),
        cross("lawing-ball", BLUE, SKY_TUMBLESTONE, IRON, SKY_TUMBLESTONE, WHITE),
        cross("lajet-ball", BLUE, SKY_TUMBLESTONE, GOLD, SKY_TUMBLESTONE, WHITE),
    )

    /**
     * What is crafted besides balls: everybody has these recipes, and there is only one of each item.
     * The frontend does not show them yet.
     */
    val ITEM_RECIPES: List<Recipe> = listOf(
        Recipe(
            GlobalItem.EXP_SHARE.id,
            1,
            listOf(DIAMOND, DIAMOND, DIAMOND, IRON, IRON, IRON, IRON, null, IRON),
        ),
    )

    /** The item that unlocks the recipe of [ball] */
    fun recipeItem(ball: String) = "recipe-$ball"

    /** One item per recipe, the Poké Ball one too */
    val RECIPE_ITEMS: List<String> = RECIPES.map { recipeItem(it.item) }

    private val ITEMS = (MATERIALS + RECIPE_ITEMS).toSet()

    /** Whether it is a material or a recipe item */
    fun isWorkshopItem(itemId: String) = itemId in ITEMS
}
