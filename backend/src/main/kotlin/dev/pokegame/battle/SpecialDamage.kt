package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.Serializable

internal const val COUNTER = "counter"
internal const val FINAL_GAMBIT = "final-gambit"

/** They give back twice the last hit of the turn, if it was of their own class */
internal val PARRYING_MOVES = setOf(COUNTER, "mirror-coat")

/** The accuracy of the moves that knock out at once, before the levels count */
private const val KNOCK_OUT_ACCURACY = 30
private const val SHEER_COLD_ACCURACY = 20
private const val SHEER_COLD = "sheer-cold"

/** The last hit of a move a Pokémon has taken in a turn */
@Serializable
data class Struck(val physical: Boolean, val amount: Int)

/** Whether it takes all the HP of the target, however many they are */
internal val Move.knocksOut: Boolean get() = MoveFlags.has(id, "ohko")

/** Neither the stages nor anything else change it: only how much higher the level of the user is */
internal fun knockOutChance(move: Move, attacker: Combatant, defender: Combatant): Int {
    val base = if (move.id == SHEER_COLD && "ice" !in attacker.types) SHEER_COLD_ACCURACY else KNOCK_OUT_ACCURACY
    return base + attacker.pokemon.level - defender.pokemon.level
}

/** Whether [target] is out of what [move] can do, however well it is aimed */
internal fun unaffected(move: Move, user: Combatant, target: Combatant): Boolean = when {
    move.knocksOut -> target.pokemon.level > user.pokemon.level || (move.id == SHEER_COLD && "ice" in target.types)
    // It only takes HP down to those of its user
    move.id == "endeavor" -> user.hp >= target.hp
    // It only resonates with those that share a type with its user
    move.id == SYNCHRONOISE -> user.types.none { it != NO_TYPE && it in target.types }
    // It is taken up all the same, but being dropped does nothing to it
    move.id == SKY_DROP -> "flying" in target.types
    else -> outOfReach(move, user, target)
}

/** The HP taken by the moves that do not use the formula; null for the rest. [struck] is the hit to give back */
internal fun fixedDamage(move: Move, user: Combatant, target: Combatant, struck: Struck? = null): Int? = when {
    move.id in BattleConfig.LEVEL_DAMAGE -> user.pokemon.level
    move.id in BattleConfig.SET_DAMAGE -> BattleConfig.SET_DAMAGE.getValue(move.id)
    // On average, as the hit itself draws it
    move.id == PSYWAVE -> user.pokemon.level
    move.id in BattleConfig.HALF_DAMAGE -> maxOf(target.hp / 2, 1)
    move.id in PARRYING_MOVES -> 2 * (struck?.amount ?: 0)
    move.id in RETURNING -> maxOf((struck?.amount ?: 0) * 3 / 2, 1)
    move.id == BIDE -> 2 * user.bide
    move.id == "endeavor" -> target.hp - user.hp
    move.id == FINAL_GAMBIT -> user.hp
    move.knocksOut -> target.hp
    else -> null
}

/** The power of the moves PokeAPI gives none, by the HP, the speeds, the weights or what is stockpiled */
internal fun variedPower(move: Move, user: Combatant, target: Combatant, speed: Int, foeSpeed: Int): Int? =
    when (move.id) {
        "flail", "reversal" -> desperatePower(user)
        "electro-ball" -> when (speed / maxOf(foeSpeed, 1)) {
            0 -> 40
            1 -> 60
            2 -> 80
            3 -> 120
            else -> 150
        }
        "gyro-ball" -> minOf(25 * foeSpeed / maxOf(speed, 1) + 1, 150)
        "heavy-slam", "heat-crash" -> when (user.weightFor(target) / target.weightFor(user)) {
            0, 1 -> 40
            2 -> 60
            3 -> 80
            4 -> 100
            else -> 120
        }
        "low-kick", "grass-knot" -> lowKickPower(target.weightFor(user))
        "spit-up" -> 100 * user.stockpile
        else -> powerByNeed(move, user, target)
    }

/** In hectograms, that of the Pokémon it has turned into if it has, without what Autotomize has taken away */
internal val Combatant.fullWeight: Int
    get() = maxOf(Pokedex.species(transformed?.pokemonId ?: pokemon.pokemonId).weight - shed, 1)

/** [fullWeight] as a move that [other] uses or takes finds it */
internal fun Combatant.weightFor(other: Combatant): Int {
    val weight = fullWeight
    return lightened(
        when (abilityAgainst(other)) {
            "light-metal" -> maxOf(weight / 2, 1)
            "heavy-metal" -> weight * 2
            else -> weight
        },
    )
}

/** The fewer HP it has left, the stronger */
private fun desperatePower(user: Combatant): Int {
    val left = user.hp * 48 / user.stats.hp
    return when {
        left < 2 -> 200
        left < 5 -> 150
        left < 10 -> 100
        left < 17 -> 80
        left < 33 -> 40
        else -> 20
    }
}

/** [weight] is in hectograms */
private fun lowKickPower(weight: Int): Int = when {
    weight >= 2000 -> 120
    weight >= 1000 -> 100
    weight >= 500 -> 80
    weight >= 250 -> 60
    weight >= 100 -> 40
    else -> 20
}

/** Takes the HP of a hit, which Counter and Mirror Coat may give back */
internal fun BattleTurn.land(side: SideId, amount: Int, physical: Boolean): Int {
    val taken = hurt(side, amount, DamageSource.MOVE)
    if (taken > 0) struck[side] = Struck(physical, taken)
    return taken
}

/** The user of [move] gives all it has left */
internal fun BattleTurn.faintFrom(side: SideId, move: Move) {
    if (active(side).fainted) return
    causes[side] = move.id
    hurt(side, active(side).hp, DamageSource.SELF_DESTRUCT)
}
