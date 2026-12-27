package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val SKY_DROP = "sky-drop"
private const val ELECTRO_SHOT = "electro-shot"

/** What weighs this much, in hectograms, is too heavy for a Sky Drop */
private const val TOO_HEAVY = 2000

/** The light of the sun makes them ready at once, and what hides it weakens them */
internal val SUNLIT = setOf("solar-beam", "solar-blade")

/** They raise a stat of their user as it gets ready, even if it then strikes in the same turn */
private val WARMING_UP =
    mapOf(ELECTRO_SHOT to Stat.SPECIAL_ATTACK, "meteor-beam" to Stat.SPECIAL_ATTACK, "skull-bash" to Stat.DEFENSE)

/** Their user goes up by itself, so whatever brings it down ends them */
private val FLYING_UP = setOf("bounce", "fly")

/** They come out of nowhere through what protects their target, which they lift */
internal val VANISHING = setOf("phantom-force", "shadow-force")

/** What sand reaches no more than any move that is not made for it */
private val BURIED = setOf("dig", "dive")

/** The move of [target] that keeps it out of reach, if it is hiding; for who has been taken up, the one that did it */
internal fun hidingMove(target: Combatant): String? = if (target.aloft) {
    SKY_DROP
} else {
    target.lock?.takeIf { it.kind == LockKind.CHARGE && it.move in BattleConfig.HIDING }?.move
}

/** Where terrain does not reach */
internal fun hidden(target: Combatant): Boolean = hidingMove(target) != null

/** Underground or under water, where sand does not reach either */
internal fun buried(target: Combatant): Boolean = hidingMove(target) in BURIED

/** Up in the air, or nowhere to be seen */
private fun gone(target: Combatant): Boolean = hidden(target) && !buried(target)

internal fun reaches(move: Move, target: Combatant): Boolean {
    val hiding = hidingMove(target) ?: return true
    return move.id in BattleConfig.HIDING.getValue(hiding) || (target.aloft && move.id == SKY_DROP)
}

/** Struggle finds who is under the ground or the water, but nobody that is not there at all */
internal fun outOfStruggle(target: Combatant): Boolean = gone(target)

internal val Combatant.flyingUp: Boolean get() = lock?.kind == LockKind.CHARGE && lock.move in FLYING_UP

/** Gravity, or a hit that brings it down, ends the flight of [side], which does nothing more in this turn */
internal fun BattleTurn.bringDown(side: SideId) {
    if (!active(side).flyingUp) return
    update(side) { it.copy(lock = null) }
    done += side
}

/** Whether [move] does not need its first turn, as things are for [user] */
internal fun readyAtOnce(move: String, user: Combatant, conditions: Conditions): Boolean {
    val weather = conditions.over(user)
    return (move in SUNLIT && weather?.sunny == true) || (move == ELECTRO_SHOT && weather?.rainy == true)
}

/**
 * The first turn of the moves that need two; false for the rest, and for those that strike in the
 * same turn. It is [called] when another move has made it be used
 */
internal fun BattleTurn.startCharging(side: SideId, id: String, called: Boolean = false): Boolean {
    if (id == BIDE) {
        startBiding(side)
        return true
    }
    val key = BattleConfig.CHARGING[id] ?: return false
    if (id in SUNLIT && readyAtOnce(id, active(side), conditions)) return false
    if (id == SKY_DROP) {
        val why = holdsDown(side)
        if (why != null) {
            emit(MoveUsed(side, id, called))
            why()
            afterMove(side, Pokedex.move(id), worked = false, lock = null)
            return true
        }
        update(side.other) { it.copy(aloft = true) }
    }
    message(key, side)
    insistCharging(side, id)
    WARMING_UP[id]?.let { boost(side, listOf(it to 1), side) }
    if (readyAtOnce(id, active(side), conditions)) return false
    // It is of no use to who has to take somebody up
    if (id != SKY_DROP && active(side).carries("power-herb")) {
        activateItem(side, spent = true)
        return false
    }
    update(side) { it.copy(lock = Lock(LockKind.CHARGE, id), usedMoves = it.usedMoves + id) }
    return true
}

/** What keeps [side] from taking the one in front up, as what is to be told of it; null when nothing does */
private fun BattleTurn.holdsDown(side: SideId): (() -> Unit)? {
    val target = side.other
    val foe = active(target)
    val move = Pokedex.move(SKY_DROP)
    val sure = active(side).ability == "no-guard" || foe.ability == "no-guard" || active(side).lockTurns > 0
    if (foe.fainted) return { message(MessageKey.FAILED, side) }
    if (!sure && !reaches(move, foe)) return { emit(Missed(side)) }
    guardAgainst(target, move)?.let { guard ->
        return {
            stoppedByGuard += side
            message(guard.held, target)
        }
    }
    // Not even an Infiltrator can take it from behind
    if (foe.substitute > 0) return { message(MessageKey.FAILED, side) }
    if (foe.weightFor(active(side)) >= TOO_HEAVY) return { message(MessageKey.TOO_HEAVY, target) }
    return null
}

/** Whoever had [side] up in the air lets it go, which is told unless it is by dropping it */
internal fun BattleTurn.letFall(side: SideId, told: Boolean = true) {
    if (!active(side).aloft) return
    update(side) { it.copy(aloft = false) }
    if (told) message(MessageKey.LET_GO, side)
}

/** Whether [side] is up in the air with who has taken it, and so its turn is lost */
internal fun BattleTurn.heldAloft(side: SideId): Boolean {
    val user = active(side)
    if (!user.aloft) return false
    message(MessageKey.HELD_ALOFT, side)
    update(side) { it.copy(guardStreak = 0) }
    if (user.lock != null && user.lock.kind != LockKind.RECHARGE) interrupt(side)
    return true
}

/** What is told of who shows up again without having struck */
internal fun returnOf(move: String): MessageKey = when (move) {
    in BURIED -> MessageKey.SURFACED
    in VANISHING -> MessageKey.REAPPEARED
    else -> MessageKey.CAME_DOWN
}

/** Those the battles could already play before this file, which the rival values as it always has */
private val LONG_KNOWN = setOf("solar-beam", "sky-attack", "dig", "dive")

/**
 * What is left of [amount], the damage the rival expects of [move], for having to wait a turn. Out of
 * reach it is spared a hit meanwhile, so it is worth more
 */
internal fun discounted(move: Move, amount: Int, user: Combatant, conditions: Conditions): Int = when {
    move.id !in BattleConfig.CHARGING || (move.id in LONG_KNOWN && user.ability != TRUANT) || user.lock != null -> amount
    readyAtOnce(move.id, user, conditions) || (move.id != SKY_DROP && user.carries("power-herb")) -> amount
    // It would lose the turn it strikes in
    user.ability == TRUANT -> 0
    move.id in BattleConfig.HIDING -> amount * 2 / 3
    else -> amount / 2
}

/** Whether there is no use at all in the rival using [move] now, for who is out of reach or cannot be taken up */
internal fun pointlessToReach(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    if (move.id == SKY_DROP && (foe.weightFor(self) >= TOO_HEAVY || foe.substitute > 0)) return true
    // Before it comes back, as it then can be hit
    return gone(foe) && move.aimed && !reaches(move, foe) && self.ability != "no-guard" && foe.ability != "no-guard" &&
        self.lockTurns == 0 && state.outspeeds(SideId.RIVAL)
}
