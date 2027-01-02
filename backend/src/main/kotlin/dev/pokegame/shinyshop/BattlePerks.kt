package dev.pokegame.shinyshop

import dev.pokegame.battle.ExperienceUpgrades
import dev.pokegame.battle.StreakBonus

// What the upgrades of the shop change in the battles of a user. Inside a transaction only.

const val EXP_SHARE_PLUS = "exp-share-plus"
const val CAMP = "camp"
const val EARLY_GROWTH = "early-growth"
const val PROTECTED_STREAK = "protected-streak"
const val GOLDEN_STREAK = "golden-streak"
const val FAME = "fame"

fun ShinyCatalog.experienceUpgradesOf(userId: Long): ExperienceUpgrades {
    val early = boughtFigure(userId, EARLY_GROWTH, "experienceMultiplier")
    return ExperienceUpgrades(
        boughtFigure(userId, EXP_SHARE_PLUS, "sharePercent"),
        early ?: 1,
        early?.let { get(EARLY_GROWTH).effect.getValue("untilLevel").toInt() } ?: 0,
    )
}

/** The percentage of reputation on top of what is earned */
fun ShinyCatalog.fameOf(userId: Long): Int = boughtFigure(userId, FAME, "reputationBonusPercent") ?: 0

/** The extra money of the streak, which goes up as fast as [usual] but, with the Golden streak, further */
fun ShinyCatalog.streakBonusOf(userId: Long, usual: StreakBonus): StreakBonus =
    boughtFigure(userId, GOLDEN_STREAK, "maxBonusPercent")?.let { usual.copy(maxBonus = it) } ?: usual

/** How many losses a day leave the streak against trainers as it was */
fun ShinyCatalog.forgivenLossesOf(userId: Long): Int =
    boughtFigure(userId, PROTECTED_STREAK, "lossesForgivenPerDay") ?: 0
