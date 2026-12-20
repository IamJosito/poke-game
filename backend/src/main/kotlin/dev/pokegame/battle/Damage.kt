package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import kotlin.random.Random

private const val MIN_ROLL = 85
private const val SAME_TYPE_BONUS = 1.5
private const val ADAPTED_BONUS = 2.0
private const val CRITICAL_BONUS = 1.5

/** A stat moved by its stage: [base] 2 for the stats, 3 for accuracy and evasion */
private fun stagedBy(value: Int, stage: Int, base: Int) = value * (base + maxOf(stage, 0)) / (base + maxOf(-stage, 0))

fun Combatant.speed(): Int {
    val speed = stagedBy(stats.speed, stage(Stat.SPEED), 2)
    return when {
        ability == "quick-feet" && status != null -> speed * 3 / 2
        status == Status.PARALYSIS -> speed / 2
        else -> speed
    }
}

/** The type chart, with Scrappy hitting the Ghost types */
internal fun typeMultiplier(type: String, attacker: Combatant, types: List<String>): Double {
    val scrappy = attacker.ability == "scrappy" && (type == "normal" || type == "fighting")
    return effectiveness(type, if (scrappy) types.filter { it != "ghost" } else types)
}

/** The accuracy, out of 100, of [move] used by [attacker] on [defender]; null when it cannot miss */
fun hitChance(move: Move, attacker: Combatant, defender: Combatant): Int? {
    val own = attacker.ability
    val other = defender.abilityAgainst(attacker)
    var accuracy = move.accuracy ?: return null
    if (own == "no-guard" || other == "no-guard") return null
    if (other == "wonder-skin" && move.damageClass == "status") accuracy = minOf(accuracy, 50)
    val accuracyStage = if (other == "unaware") 0 else attacker.stage(Stat.ACCURACY)
    val ignoresEvasion = own == "unaware" || own == "keen-eye" || own == "illuminate"
    val evasion = if (ignoresEvasion) 0 else defender.stage(Stat.EVASION)
    val stage = (accuracyStage - evasion).coerceIn(-BattleConfig.MAX_STAGE, BattleConfig.MAX_STAGE)
    var chance = stagedBy(accuracy, stage, 3)
    if (own == "compound-eyes") chance = chance * 13 / 10
    if (own == "hustle" && move.damageClass == "physical") chance = chance * 4 / 5
    if (other == "tangled-feet" && defender.confusion > 0) chance /= 2
    return chance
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
    multiplier: Double = type?.let { typeMultiplier(it, attacker, defender.types) } ?: 1.0,
    hitsDefense: Boolean = physical,
    /** The hit of confusion, which no ability changes */
    plain: Boolean = false,
): Int {
    if (multiplier == 0.0) {
        return 0
    }
    val attacking = if (physical) Stat.ATTACK else Stat.SPECIAL_ATTACK
    val defending = if (hitsDefense) Stat.DEFENSE else Stat.SPECIAL_DEFENSE
    val own = if (plain) NO_ABILITY else attacker.ability
    val other = if (plain) NO_ABILITY else defender.abilityAgainst(attacker)
    val raw = if (other == "unaware") 0 else attacker.stage(attacking)
    val attackStage = if (critical) maxOf(raw, 0) else raw
    val defenseStage = if (own == "unaware") 0 else defender.stage(defending).let { if (critical) minOf(it, 0) else it }
    val attack = stagedBy(if (physical) attacker.stats.attack else attacker.stats.specialAttack, attackStage, 2)
    val defense = stagedBy(if (hitsDefense) defender.stats.defense else defender.stats.specialDefense, defenseStage, 2)

    var total = (2 * attacker.pokemon.level / 5 + 2) * power * attack / maxOf(defense, 1) / 50 + 2
    if (critical) total = (total * CRITICAL_BONUS).toInt()
    if (critical && own == "sniper") total = (total * CRITICAL_BONUS).toInt()
    total = total * roll / 100
    if (type != null && type in attacker.types) {
        total = (total * if (own == "adaptability") ADAPTED_BONUS else SAME_TYPE_BONUS).toInt()
    }
    total = (total * multiplier).toInt()
    if (physical && attacker.status == Status.BURN && own != "guts") total /= 2
    if (!plain) {
        val strike = Strike(attacker, defender, type, physical, multiplier)
        total = (total * (ABILITIES[own]?.attack?.invoke(strike) ?: 1.0)).toInt()
        total = (total * (ABILITIES[other]?.taken?.invoke(strike) ?: 1.0)).toInt()
        if (own == "tinted-lens" && multiplier < 1) total *= 2
    }
    return maxOf(total, 1)
}

/** A random factor for [damage] */
fun damageRoll(random: Random): Int = MIN_ROLL + random.nextInt(100 - MIN_ROLL + 1)
