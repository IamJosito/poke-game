package dev.pokegame.daycare

import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.shinyUpgradesOf
import kotlin.math.ceil
import kotlin.random.Random

private const val PERCENT = 100

/**
 * What the upgrades of a user change at the daycare, with the figures of their `effect`: the couples that
 * fit, the share of the official battles an egg needs to hatch, how often it brings twins and how many
 * mystery eggs a week gives, none without that upgrade.
 */
data class DaycarePerks(
    val slots: Int = DaycareRules.BASE_SLOTS,
    val hatchPercent: Int = PERCENT,
    val twinsPercent: Int = 0,
    val mysteryEggsPerWeek: Int = 0,
) {
    /** The battles to win for an egg that officially needs [official], rounded up */
    fun battlesToHatch(official: Int): Int = ceil(official * hatchPercent / PERCENT.toDouble()).toInt()

    /** Draws nothing without the upgrade */
    fun laysTwins(random: Random): Boolean = twinsPercent > 0 && random.nextInt(PERCENT) < twinsPercent
}

/** Inside a transaction only. */
fun daycarePerksOf(userId: Long, shop: ShinyCatalog): DaycarePerks {
    val owned = shinyUpgradesOf(userId)
    fun figure(upgrade: String, name: String): Int? =
        if (upgrade in owned) shop[upgrade].effect.getValue(name).toInt() else null

    val base = DaycarePerks()
    return DaycarePerks(
        slots = figure("daycare-slots", "pairs") ?: base.slots,
        hatchPercent = figure("incubator", "hatchBattlesPercent") ?: base.hatchPercent,
        twinsPercent = figure("twins", "twinsPercent") ?: base.twinsPercent,
        mysteryEggsPerWeek = figure("mystery-egg", "eggsPerWeek") ?: base.mysteryEggsPerWeek,
    )
}
