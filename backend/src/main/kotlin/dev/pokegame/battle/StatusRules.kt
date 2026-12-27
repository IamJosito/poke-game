package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.StatusActive
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured

/** Those Synchronize gives back */
private val SYNCHRONIZED = setOf(Status.BURN, Status.PARALYSIS, Status.POISON, Status.BAD_POISON)

/** Those that take HP at the end of each turn */
private val WEARING = setOf(Status.BURN, Status.POISON, Status.BAD_POISON)

/** The types a status does not affect */
private val IMMUNE = mapOf(
    Status.BURN to setOf("fire"),
    Status.PARALYSIS to setOf("electric"),
    Status.POISON to setOf("poison", "steel"),
    Status.BAD_POISON to setOf("poison", "steel"),
    Status.FREEZE to setOf("ice"),
)

internal fun Combatant.immuneByType(status: Status): Boolean = types.any { it in IMMUNE[status].orEmpty() }

/** Whether [status] would take on the active Pokémon of [side], its ability aside */
private fun BattleTurn.accepts(side: SideId, status: Status): Boolean {
    val target = active(side)
    return when {
        target.fainted || conditions.prevents(status, target) -> false
        status == Status.CONFUSION -> target.confusion == 0
        target.status != null || target.immuneByType(status) -> false
        else -> status != Status.SLEEP || !uproaring()
    }
}

/** Whether the ability of [side] is what keeps [status], coming from [from], off it */
internal fun BattleTurn.abilityBlocks(side: SideId, status: Status, from: SideId): Boolean =
    accepts(side, status) && abilityKeepsOff(side, status, from)

/** [abilityBlocks], whatever else there is */
internal fun BattleTurn.abilityKeepsOff(side: SideId, status: Status, from: SideId): Boolean {
    val target = active(side)
    val ability = if (from == side) target.ability else target.abilityAgainst(active(from))
    val guarded = ability == "leaf-guard" && status != Status.CONFUSION && conditions.over(target)?.sunny == true
    return guarded || status in ABILITIES[ability]?.blocksStatus.orEmpty()
}

internal fun BattleTurn.canTake(side: SideId, status: Status, from: SideId): Boolean =
    accepts(side, status) && !shelters(Barrier.SAFEGUARD, side, from) && !abilityBlocks(side, status, from)

/** Whether Safeguard is what keeps [status], coming from [from], off [side] */
internal fun BattleTurn.safeguarded(side: SideId, status: Status, from: SideId): Boolean =
    accepts(side, status) && shelters(Barrier.SAFEGUARD, side, from)

/** Gives [status] to the active Pokémon of [side]; false when it cannot take it */
internal fun BattleTurn.inflict(
    side: SideId,
    status: Status,
    from: SideId = side.other,
    hazard: Hazard? = null,
    yawned: Boolean = false,
): Boolean {
    if (!canTake(side, status, from)) {
        return false
    }
    if (status == Status.CONFUSION) {
        // It gets over it on the last count, so it is confused from 1 to 4 of its turns
        update(side) { it.copy(confusion = 2 + random.nextInt(4)) }
    } else {
        // It wakes up on the last count, so it sleeps from 1 to 3 of its turns
        val turns = if (status == Status.SLEEP) 2 + random.nextInt(3) else 0
        update(side) { it.copy(status = status, statusTurns = turns) }
    }
    emit(StatusApplied(side, status, hazard, yawned))
    if (from != side && status in SYNCHRONIZED && active(side).ability == "synchronize" &&
        canTake(from, status, side)
    ) {
        announce(side)
        inflict(from, status, side)
    }
    return true
}

internal fun BattleTurn.cure(side: SideId) {
    val status = active(side).status ?: return
    update(side) { it.copy(status = null, statusTurns = 0, volatiles = it.volatiles - Volatile.HAVING_NIGHTMARES) }
    emit(StatusCured(side, status))
}

/** It gets over its confusion */
internal fun BattleTurn.clearHead(side: SideId) {
    if (active(side).confusion == 0) return
    update(side) { it.copy(confusion = 0) }
    emit(StatusCured(side, Status.CONFUSION))
}

/** Shows why the Pokémon of [side] cannot move */
private fun BattleTurn.stopped(side: SideId, status: Status, key: MessageKey): Boolean {
    emit(StatusActive(side, status))
    message(key, side)
    return false
}

/** Nobody falls asleep during an uproar */
private fun BattleTurn.uproaring(): Boolean = state.uproaring()

internal fun BattleState.uproaring(): Boolean = SideId.entries.any { team(it).current.lock?.kind == LockKind.UPROAR }

/** What may happen before the active Pokémon of [side] uses [move]; false when it cannot */
internal fun BattleTurn.canAct(side: SideId, move: String): Boolean {
    when (active(side).status) {
        Status.SLEEP -> {
            val slept = if (active(side).ability == "early-bird") 2 else 1
            update(side) { it.copy(statusTurns = it.statusTurns - slept) }
            if (active(side).statusTurns <= 0) {
                cure(side)
            } else if (move == "snore" || move == SLEEP_TALK) {
                // They only work asleep
                emit(StatusActive(side, Status.SLEEP))
                message(MessageKey.ASLEEP, side)
            } else {
                return stopped(side, Status.SLEEP, MessageKey.ASLEEP)
            }
        }
        Status.FREEZE -> {
            // Its own heat thaws it
            val melts = MoveFlags.has(move, "defrost") && !forbidden(moveOf(move), active(side))
            if (!melts && !chance(BattleConfig.THAW_CHANCE)) return stopped(side, Status.FREEZE, MessageKey.FROZEN)
            cure(side)
        }
        else -> {}
    }
    if (loafs(side)) return false
    if (side in flinched) {
        message(MessageKey.FLINCHED, side)
        if (active(side).ability == "steadfast") trigger(side, Stat.SPEED, 1)
        return false
    }
    if (stopped(side, move)) {
        return false
    }
    if (active(side).confusion > 0 && !shakesOffConfusion(side)) {
        return false
    }
    if (active(side).status == Status.PARALYSIS && chance(BattleConfig.FULL_PARALYSIS_CHANCE)) {
        return stopped(side, Status.PARALYSIS, MessageKey.PARALYZED)
    }
    if (active(side).infatuated) {
        message(MessageKey.IN_LOVE, side)
        if (chance(BattleConfig.INFATUATION_CHANCE)) {
            message(MessageKey.IMMOBILIZED_BY_LOVE, side)
            return false
        }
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
    val room = Conditions(wonderRoom = conditions.wonderRoom)
    val amount = damage(
        self,
        self,
        BattleConfig.CONFUSION_POWER,
        type = null,
        physical = true,
        conditions = room,
        plain = true,
    )
    hurt(side, amount, DamageSource.CONFUSION)
    return false
}

/** Burn and poison, after both sides have moved */
internal fun BattleTurn.endOfTurn(side: SideId) {
    val target = active(side)
    if (target.fainted) {
        return
    }
    val status = target.status ?: return
    if (target.ability == "shed-skin" && chance(BattleConfig.SHED_SKIN_CHANCE)) {
        announce(side)
        cure(side)
        return
    }
    if (target.ability == "magic-guard") {
        if (status in WEARING) learn(side)
        return
    }
    val max = target.stats.hp
    val (amount, source) = when (status) {
        Status.BURN -> (if (target.ability == "heatproof") max / 32 else max / 16) to DamageSource.BURN
        Status.POISON -> max / 8 to DamageSource.POISON
        Status.BAD_POISON -> {
            update(side) { it.copy(statusTurns = it.statusTurns + 1) }
            max * active(side).statusTurns / 16 to DamageSource.POISON
        }
        else -> return
    }
    if (source == DamageSource.POISON && healByPoison(side)) return
    if (source == DamageSource.BURN && target.ability == "heatproof") learn(side)
    emit(StatusActive(side, status))
    hurt(side, maxOf(amount, 1), source)
}
