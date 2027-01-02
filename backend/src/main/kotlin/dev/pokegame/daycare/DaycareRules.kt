package dev.pokegame.daycare

/** The figures of the daycare, which the upgrades of the shiny token shop change: see [DaycarePerks] */
object DaycareRules {
    /** The couples every user can leave, and the most an upgrade may take them to */
    const val BASE_SLOTS = 1
    const val MAX_SLOTS = 3

    /** The battles a couple has to see won before it leaves an egg */
    const val BATTLES_FOR_AN_EGG = 3

    /** Per cent of the times the ability of the mother passes on, by whether it is a hidden one */
    const val ABILITY_CHANCE = 80
    const val HIDDEN_ABILITY_CHANCE = 60

    /** Per cent of shiny hatchlings with none, one and both parents shiny */
    val SHINY_CHANCES = listOf(1, 2, 4)

    const val MAX_EGG_MOVES = 4

    /** The species that never breeds with itself, and with which every other one shows what it lays */
    const val DITTO = 132

    /** Who holds it passes on its nature */
    const val NATURE_ITEM = "everstone"
}
