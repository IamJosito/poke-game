package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import kotlin.random.Random

private const val MIN_ROLL = 85
private const val SAME_TYPE_BONUS = 1.5
private const val CRITICAL_BONUS = 1.5

/** A stat moved by its stage: [base] 2 for the stats, 3 for accuracy and evasion */
private fun stagedBy(value: Int, stage: Int, base: Int) = value * (base + maxOf(stage, 0)) / (base + maxOf(-stage, 0))

fun Combatant.speed(): Int {
    val speed = stagedBy(stats.speed, stage(Stat.SPEED), 2)
    return if (status == Status.PARALYSIS) speed / 2 else speed
}

/** The accuracy, out of 100, of [move] used by [attacker] on [defender]; null when it cannot miss */
fun hitChance(move: Move, attacker: Combatant, defender: Combatant): Int? {
    val accuracy = move.accuracy ?: return null
    val stage = (attacker.stage(Stat.ACCURACY) - defender.stage(Stat.EVASION))
        .coerceIn(-BattleConfig.MAX_STAGE, BattleConfig.MAX_STAGE)
    return stagedBy(accuracy, stage, 3)
}

/**
 * The official formula. [roll] is the random factor out of 100, from 85. A critical hit leaves out
 * the stages that would make it weaker. A move of no [type] has no bonus nor weaknesses. Some
 * moves have a [multiplier] other than the one of the chart, or hit the other defense.
 */
fun damage(
    attacker: Combatant,
    defender: Combatant,
    power: Int,
    type: String?,
    physical: Boolean,
    critical: Boolean = false,
    roll: Int = 100,
    multiplier: Double = type?.let { effectiveness(it, defender.types) } ?: 1.0,
    hitsDefense: Boolean = physical,
): Int {
    if (multiplier == 0.0) {
        return 0
    }
    val attacking = if (physical) Stat.ATTACK else Stat.SPECIAL_ATTACK
    val defending = if (hitsDefense) Stat.DEFENSE else Stat.SPECIAL_DEFENSE
    val attackStage = attacker.stage(attacking).let { if (critical) maxOf(it, 0) else it }
    val defenseStage = defender.stage(defending).let { if (critical) minOf(it, 0) else it }
    val attack = stagedBy(if (physical) attacker.stats.attack else attacker.stats.specialAttack, attackStage, 2)
    val defense = stagedBy(if (hitsDefense) defender.stats.defense else defender.stats.specialDefense, defenseStage, 2)

    var total = (2 * attacker.pokemon.level / 5 + 2) * power * attack / maxOf(defense, 1) / 50 + 2
    if (critical) total = (total * CRITICAL_BONUS).toInt()
    total = total * roll / 100
    if (type != null && type in attacker.types) total = (total * SAME_TYPE_BONUS).toInt()
    total = (total * multiplier).toInt()
    if (physical && attacker.status == Status.BURN) total /= 2
    return maxOf(total, 1)
}

/** A random factor for [damage] */
fun damageRoll(random: Random): Int = MIN_ROLL + random.nextInt(100 - MIN_ROLL + 1)
