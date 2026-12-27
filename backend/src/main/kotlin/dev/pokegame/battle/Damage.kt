package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import kotlin.random.Random

private const val MIN_ROLL = 85
private const val SAME_TYPE_BONUS = 1.5
private const val ADAPTED_BONUS = 2.0
private const val CRITICAL_BONUS = 1.5
private const val WEATHER_BONUS = 1.5
private const val TERRAIN_BONUS = 1.3

/** Mud Sport and Water Sport, out of 4096 */
private const val SPORT_POWER = 1352

/** Snow Cloak and Sand Veil, out of 4096 */
private const val VEIL_ACCURACY = 3277

/** Victory Star, out of 4096 */
private const val VICTORY_ACCURACY = 4506

/** Gravity, out of 4096 */
private const val GRAVITY_ACCURACY = 6840
private const val SUNNY_STORM_ACCURACY = 50

/** They do not miss in the rain either, but the sun does nothing to them */
private val RAINY_STORMS = setOf("bleakwind-storm", "sandsear-storm", "wildbolt-storm")

/** Micle Berry, out of 4096 */
private const val MICLE_ACCURACY = 4915

/** A stat moved by its stage: [base] 2 for the stats, 3 for accuracy and evasion */
private fun stagedBy(value: Int, stage: Int, base: Int) = value * (base + maxOf(stage, 0)) / (base + maxOf(-stage, 0))

fun Combatant.speed(conditions: Conditions = Conditions()): Int {
    val weather = conditions.over(this)
    val hastened = (ability == "chlorophyll" && weather?.sunny == true) ||
        (ability == "swift-swim" && weather?.rainy == true) ||
        (ability == "sand-rush" && weather == Weather.SANDSTORM) ||
        (ability == "slush-rush" && weather.frosty) ||
        (ability == "unburden" && heldItem == null && Volatile.UNBURDENED in volatiles)
    val staged = stagedBy(stats.speed, stage(Stat.SPEED), 2).let { if (hastened) it * 2 else if (slowed) it / 2 else it }
    val speed = (staged * (itemRules?.speed?.invoke(this) ?: 1.0)).toInt()
    return when {
        ability == "quick-feet" && status != null -> speed * 3 / 2
        status == Status.PARALYSIS -> speed / 2
        else -> speed
    }
}

/** The speed of who is fighting for [side], with its Tailwind */
internal fun BattleState.speedOf(side: SideId): Int =
    team(side).current.speed(conditions()) * if (Barrier.TAILWIND in side(side).barriers) 2 else 1

/** Its Defense and Special Defense, which Wonder Room swaps */
internal fun Combatant.defenses(conditions: Conditions): Pair<Int, Int> =
    if (conditions.wonderRoom) stats.specialDefense to stats.defense else stats.defense to stats.specialDefense

/** The type chart, with Scrappy hitting the Ghost types */
internal fun typeMultiplier(type: String, attacker: Combatant, types: List<String>): Double {
    val scrappy = attacker.ability == "scrappy" && (type == "normal" || type == "fighting")
    return effectiveness(type, if (scrappy) types.filter { it != "ghost" } else types)
}

/** Strong winds take away what makes the Flying types weak */
internal fun windswept(type: String, types: List<String>, multiplier: Double, weather: Weather?): Double {
    val weakness = "flying" in types && effectiveness(type, listOf("flying")) > 1
    return if (weather == Weather.STRONG_WINDS && weakness) multiplier / 2 else multiplier
}

/** The accuracy of [move] as the weather leaves it; null when it cannot miss */
private fun accuracyIn(move: Move, weather: Weather?): Int? {
    val storm = move.id == "thunder" || move.id == "hurricane"
    return when {
        (storm || move.id in RAINY_STORMS) && weather?.rainy == true -> null
        move.id == "blizzard" && weather.frosty -> null
        storm && weather?.sunny == true -> SUNNY_STORM_ACCURACY
        else -> move.accuracy
    }
}

/**
 * The accuracy, out of 100, of [move] used by [attacker] on [defender]; null when it cannot miss.
 * [late] tells that the defender has already acted in this turn.
 */
fun hitChance(
    move: Move,
    attacker: Combatant,
    defender: Combatant,
    conditions: Conditions = Conditions(),
    late: Boolean = false,
): Int? {
    val own = attacker.ability
    val other = defender.abilityAgainst(attacker)
    if (move.id in BattleConfig.STOMPING && Volatile.MINIMIZED in defender.volatiles) return null
    var accuracy = accuracyIn(move, conditions.over(defender)) ?: return null
    if (
        own == "no-guard" || other == "no-guard" || attacker.lockTurns > 0 ||
        Volatile.EXPOSED in defender.volatiles
    ) {
        return null
    }
    if (move.knocksOut) return knockOutChance(move, attacker, defender)
    if (defender.lifted > 0) return null
    if (other == "wonder-skin" && move.damageClass == "status") accuracy = minOf(accuracy, 50)
    val accuracyStage = if (other == "unaware") 0 else attacker.stage(Stat.ACCURACY)
    val ignoresEvasion = own == "unaware" || own == "keen-eye" || own == "illuminate" ||
        move.id in UNMINDFUL
    val evasion = when {
        ignoresEvasion -> 0
        defender.seenThrough -> minOf(defender.stage(Stat.EVASION), 0)
        else -> defender.stage(Stat.EVASION)
    }
    val stage = (accuracyStage - evasion).coerceIn(-BattleConfig.MAX_STAGE, BattleConfig.MAX_STAGE)
    var chance = stagedBy(accuracy, stage, 3)
    if (Volatile.HEAVY in attacker.volatiles) chance = chance * GRAVITY_ACCURACY / 4096
    if (own == "victory-star") chance = chance * VICTORY_ACCURACY / 4096
    if (own == "compound-eyes") chance = chance * 13 / 10
    if (own == "hustle" && move.damageClass == "physical") chance = chance * 4 / 5
    if (other == "tangled-feet" && defender.confusion > 0) chance /= 2
    if (attacker.aiming) chance = chance * MICLE_ACCURACY / 4096
    val veiled = (other == "sand-veil" && conditions.weather == Weather.SANDSTORM) ||
        (other == "snow-cloak" && conditions.weather.frosty)
    if (veiled) chance = chance * VEIL_ACCURACY / 4096
    attacker.itemRules?.aims?.let { chance = chance * it(late) / 4096 }
    return chance * (defender.itemRules?.aimedAt ?: 4096) / 4096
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
    conditions: Conditions = Conditions(),
    multiplier: Double = type?.let {
        windswept(it, defender.types, typeMultiplier(it, attacker, defender.typesAgainst(it)), conditions.weather)
    } ?: 1.0,
    hitsDefense: Boolean = physical,
    /** The hit of confusion, which no ability nor item changes */
    plain: Boolean = false,
    /** A barrier takes half of it */
    softened: Boolean = false,
    /** What the items multiply it by at the end */
    byItem: Double = 1.0,
    /** The move it is of, for the few that use other stats or follow other rules */
    move: String? = null,
): Int {
    if (multiplier == 0.0) {
        return 0
    }
    val attacking = if (physical) Stat.ATTACK else Stat.SPECIAL_ATTACK
    val defending = if (hitsDefense) Stat.DEFENSE else Stat.SPECIAL_DEFENSE
    val own = if (plain) NO_ABILITY else attacker.ability
    val other = if (plain) NO_ABILITY else defender.abilityAgainst(attacker)
    // Foul Play uses the strength of who takes it, and Body Press the Defense of who uses it
    val raw = when {
        move == FOUL_PLAY -> defender.stage(attacking)
        other == "unaware" -> 0
        move == BODY_PRESS -> attacker.stage(Stat.DEFENSE)
        else -> attacker.stage(attacking)
    }
    val attackStage = if (critical) maxOf(raw, 0) else raw
    val defenseStage = if (own == "unaware" || move in UNMINDFUL) 0 else defender.stage(defending).let { if (critical) minOf(it, 0) else it }
    val strength = when {
        move == FOUL_PLAY -> defender.stats.attack
        move == BODY_PRESS -> attacker.defenses(conditions).first
        physical -> attacker.stats.attack
        else -> attacker.stats.specialAttack
    }
    val unaided = stagedBy(strength, attackStage, 2)
    val attack = (unaided * (attacker.itemRules.takeUnless { plain }?.attack?.invoke(physical) ?: 1.0)).toInt()
    val (usual, special) = defender.defenses(conditions)
    val staged = stagedBy(if (hitsDefense) usual else special, defenseStage, 2)
    // Sandstorm toughens the Rock types against special moves and snow the Ice ones against physical ones
    val toughened = if (hitsDefense) {
        conditions.weather == Weather.SNOW && "ice" in defender.types
    } else {
        conditions.weather == Weather.SANDSTORM && "rock" in defender.types
    }
    val sturdier = defender.itemRules.takeUnless { plain }?.defense?.invoke(defender, hitsDefense) ?: 1.0
    val defense = ((if (toughened) staged * 3 / 2 else staged) * sturdier).toInt()

    var total = (2 * attacker.pokemon.level / 5 + 2) * power * attack / maxOf(defense, 1) / 50 + 2
    if (critical) total = (total * CRITICAL_BONUS).toInt()
    if (critical && own == "sniper") total = (total * CRITICAL_BONUS).toInt()
    total = total * roll / 100
    if (type != null && type != NO_TYPE && type in attacker.types) {
        total = (total * if (own == "adaptability") ADAPTED_BONUS else SAME_TYPE_BONUS).toInt()
    }
    total = (total * multiplier).toInt()
    if (physical && attacker.status == Status.BURN && own != "guts" && move != FACADE) total /= 2
    if (!plain) {
        total = (total * fieldBoost(type, attacker, defender, conditions, steams = move == HYDRO_STEAM)).toInt()
        val strike = Strike(attacker, defender, type, physical, multiplier, conditions.over(attacker), move, hitsDefense)
        total = (total * (ABILITIES[own]?.attack?.invoke(strike) ?: 1.0)).toInt()
        val taken = strike.copy(weather = conditions.over(defender))
        total = (total * (ABILITIES[other]?.taken?.invoke(taken) ?: 1.0)).toInt()
        if (own == "tinted-lens" && multiplier < 1) total *= 2
    }
    if (softened) total /= 2
    if (!plain && Volatile.EXPOSED in defender.volatiles) total *= 2
    total = (total * byItem).toInt()
    return maxOf(total, 1)
}

/** What the weather and the terrain do to a move of [type] */
private fun fieldBoost(
    type: String?,
    attacker: Combatant,
    defender: Combatant,
    conditions: Conditions,
    /** The sun makes it stronger although it is of Water */
    steams: Boolean,
): Double {
    val above = conditions.over(defender)
    val weather = when {
        steams && conditions.over(attacker)?.sunny == true -> WEATHER_BONUS
        type == "water" && above?.rainy == true -> WEATHER_BONUS
        type == "fire" && above?.sunny == true -> WEATHER_BONUS
        type == "water" && above?.sunny == true -> 1 / 2.0
        type == "fire" && above?.rainy == true -> 1 / 2.0
        else -> 1.0
    }
    val terrain = conditions.terrain
    val powered = attacker.grounded && (
        (terrain == Terrain.ELECTRIC && type == "electric") ||
            (terrain == Terrain.GRASSY && type == "grass") ||
            (terrain == Terrain.PSYCHIC && type == "psychic")
        )
    val softened = terrain == Terrain.MISTY && type == "dragon" && defender.grounded
    val sported = (conditions.muddy && type == "electric") || (conditions.soaked && type == "fire")
    return weather * (if (powered) TERRAIN_BONUS else 1.0) * (if (softened) 0.5 else 1.0) *
        (if (sported) SPORT_POWER / 4096.0 else 1.0)
}

/** A random factor for [damage] */
fun damageRoll(random: Random): Int = MIN_ROLL + random.nextInt(100 - MIN_ROLL + 1)
