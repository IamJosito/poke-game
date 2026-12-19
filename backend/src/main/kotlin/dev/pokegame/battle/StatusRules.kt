package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.StatusActive
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured

/** The types a status does not affect */
private val IMMUNE = mapOf(
    Status.BURN to setOf("fire"),
    Status.PARALYSIS to setOf("electric"),
    Status.POISON to setOf("poison", "steel"),
    Status.BAD_POISON to setOf("poison", "steel"),
    Status.FREEZE to setOf("ice"),
)

/** Gives [status] to the active Pokémon of [side]; false when it cannot take it */
internal fun BattleTurn.inflict(side: SideId, status: Status): Boolean {
    val target = active(side)
    if (target.fainted) {
        return false
    }
    if (status == Status.CONFUSION) {
        if (target.confusion > 0) return false
        // It gets over it on the last count, so it is confused from 1 to 4 of its turns
        update(side) { it.copy(confusion = 2 + random.nextInt(4)) }
    } else {
        if (target.status != null || target.types.any { it in IMMUNE[status].orEmpty() }) return false
        if (status == Status.SLEEP && uproaring()) return false
        // It wakes up on the last count, so it sleeps from 1 to 3 of its turns
        val turns = if (status == Status.SLEEP) 2 + random.nextInt(3) else 0
        update(side) { it.copy(status = status, statusTurns = turns) }
    }
    emit(StatusApplied(side, status))
    return true
}

internal fun BattleTurn.cure(side: SideId) {
    val status = active(side).status ?: return
    update(side) { it.copy(status = null, statusTurns = 0) }
    emit(StatusCured(side, status))
}

/** Shows why the Pokémon of [side] cannot move */
private fun BattleTurn.stopped(side: SideId, status: Status, key: MessageKey): Boolean {
    emit(StatusActive(side, status))
    message(key, side)
    return false
}

/** Nobody falls asleep during an uproar */
private fun BattleTurn.uproaring(): Boolean = SideId.entries.any { active(it).lock?.kind == LockKind.UPROAR }

/** What may happen before the active Pokémon of [side] uses [move]; false when it cannot */
internal fun BattleTurn.canAct(side: SideId, move: String): Boolean {
    when (active(side).status) {
        Status.SLEEP -> {
            update(side) { it.copy(statusTurns = it.statusTurns - 1) }
            if (active(side).statusTurns <= 0) {
                cure(side)
            } else if (move == "snore") {
                // Snore only works asleep
                emit(StatusActive(side, Status.SLEEP))
                message(MessageKey.ASLEEP, side)
            } else {
                return stopped(side, Status.SLEEP, MessageKey.ASLEEP)
            }
        }
        Status.FREEZE -> {
            if (!chance(BattleConfig.THAW_CHANCE)) return stopped(side, Status.FREEZE, MessageKey.FROZEN)
            cure(side)
        }
        else -> {}
    }
    if (side in flinched) {
        message(MessageKey.FLINCHED, side)
        return false
    }
    if (active(side).confusion > 0 && !shakesOffConfusion(side)) {
        return false
    }
    if (active(side).status == Status.PARALYSIS && chance(BattleConfig.FULL_PARALYSIS_CHANCE)) {
        return stopped(side, Status.PARALYSIS, MessageKey.PARALYZED)
    }
    return true
}

/** False when the confused Pokémon hurts itself instead */
private fun BattleTurn.shakesOffConfusion(side: SideId): Boolean {
    update(side) { it.copy(confusion = it.confusion - 1) }
    if (active(side).confusion == 0) {
        emit(StatusCured(side, Status.CONFUSION))
        return true
    }
    emit(StatusActive(side, Status.CONFUSION))
    if (random.nextInt(3) >= BattleConfig.CONFUSION_HITS_OF_THREE) {
        return true
    }
    message(MessageKey.HURT_ITSELF, side)
    val self = active(side)
    hurt(side, damage(self, self, BattleConfig.CONFUSION_POWER, type = null, physical = true), DamageSource.CONFUSION)
    return false
}

/** Burn and poison, after both sides have moved */
internal fun BattleTurn.endOfTurn(side: SideId) {
    val target = active(side)
    if (target.fainted) {
        return
    }
    val status = target.status ?: return
    val max = target.stats.hp
    val (amount, source) = when (status) {
        Status.BURN -> max / 16 to DamageSource.BURN
        Status.POISON -> max / 8 to DamageSource.POISON
        Status.BAD_POISON -> {
            update(side) { it.copy(statusTurns = it.statusTurns + 1) }
            max * active(side).statusTurns / 16 to DamageSource.POISON
        }
        else -> return
    }
    emit(StatusActive(side, status))
    hurt(side, maxOf(amount, 1), source)
}
