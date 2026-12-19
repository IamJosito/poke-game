package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Effectiveness
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

private val SELF_TARGETS = setOf("user", "user-and-allies", "users-field", "user-or-ally")

private val AILMENTS = mapOf(
    "burn" to Status.BURN,
    "paralysis" to Status.PARALYSIS,
    "sleep" to Status.SLEEP,
    "poison" to Status.POISON,
    "freeze" to Status.FREEZE,
    "confusion" to Status.CONFUSION,
)

/** The active Pokémon of [side] uses the move of [id], or Struggles when it has no PP left */
internal fun BattleTurn.useMove(side: SideId, id: String) {
    if (!canAct(side)) {
        return
    }
    if (active(side).moves.all { it.pp == 0 }) {
        struggle(side)
        return
    }
    update(side) { user ->
        user.copy(moves = user.moves.map { if (it.id == id) it.copy(pp = it.pp - 1) else it })
    }
    emit(MoveUsed(side, id))
    val move = Pokedex.move(id)
    val self = move.damageClass == "status" && move.target in SELF_TARGETS
    val targetSide = if (self) side else side.other
    if (!self) {
        if (active(targetSide).fainted) {
            message(MessageKey.FAILED, side)
            return
        }
        val accuracy = hitChance(move, active(side), active(targetSide))
        if (accuracy != null && !chance(accuracy)) {
            emit(Missed(side))
            return
        }
    }
    if (move.damageClass == "status") {
        useStatusMove(side, targetSide, move)
    } else {
        attack(side, move)
    }
}

/** It has no type, cannot miss and costs a quarter of the HP */
private fun BattleTurn.struggle(side: SideId) {
    message(MessageKey.NO_PP, side)
    emit(MoveUsed(side, BattleConfig.STRUGGLE))
    val user = active(side)
    val amount = damage(
        user,
        active(side.other),
        BattleConfig.STRUGGLE_POWER,
        type = null,
        physical = true,
        roll = damageRoll(random),
    )
    hurt(side.other, amount, DamageSource.MOVE)
    hurt(side, maxOf(user.stats.hp * BattleConfig.STRUGGLE_RECOIL / 100, 1), DamageSource.RECOIL)
}

private fun statusOf(move: Move): Status? =
    if (move.id in BattleConfig.BADLY_POISONING) Status.BAD_POISON else AILMENTS[move.effect.ailment]

private fun BattleTurn.useStatusMove(side: SideId, targetSide: SideId, move: Move) {
    val effect = move.effect
    val status = statusOf(move)
    // Thunder Wave is an Electric move, so it does nothing to Ground types
    if (move.type == "electric" && targetSide != side && effectiveness(move.type, active(targetSide).types) == 0.0) {
        message(MessageKey.NO_EFFECT, targetSide)
        return
    }
    var done = false
    if (effect.healing > 0) {
        done = heal(targetSide, active(targetSide).stats.hp * effect.healing / 100)
    }
    if (effect.statChanges.isNotEmpty()) {
        changeStats(targetSide, move)
        done = true
    }
    if (status != null) {
        done = inflict(targetSide, status) || done
    }
    // Splash never does anything
    if (!done) {
        message(MessageKey.FAILED, side)
    }
}

private fun BattleTurn.changeStats(side: SideId, move: Move) {
    if (active(side).fainted) {
        return
    }
    for (change in move.effect.statChanges) {
        val stat = Stat.entries.first { it.id == change.stat }
        val before = active(side).stage(stat)
        val after = (before + change.change).coerceIn(-BattleConfig.MAX_STAGE, BattleConfig.MAX_STAGE)
        update(side) { it.copy(stages = it.stages + (stat to after)) }
        emit(StatChanged(side, stat, after - before, after))
    }
}

private fun BattleTurn.hits(move: Move): Int {
    val min = move.effect.minHits ?: return 1
    val max = move.effect.maxHits ?: min
    if (min == max) {
        return min
    }
    // 2 and 3 hits 35 % of the time each, 4 and 5 hits 15 %
    val roll = random.nextInt(100)
    return when {
        roll < 35 -> 2
        roll < 70 -> 3
        roll < 85 -> 4
        else -> 5
    }
}

private fun BattleTurn.attack(side: SideId, move: Move) {
    val target = side.other
    val multiplier = effectiveness(move.type, active(target).types)
    if (multiplier == 0.0) {
        message(MessageKey.NO_EFFECT, target)
        return
    }
    val fixed = when (move.id) {
        in BattleConfig.LEVEL_DAMAGE -> active(side).pokemon.level
        in BattleConfig.HALF_DAMAGE -> maxOf(active(target).hp / 2, 1)
        else -> null
    }
    val dealt = if (fixed != null) {
        hurt(target, fixed, DamageSource.MOVE)
    } else {
        strike(side, move).also {
            if (multiplier != 1.0) emit(Effectiveness(target, multiplier))
        }
    }
    afterDamage(side, move, dealt)
}

/** Every hit of a move with power; returns the HP taken */
private fun BattleTurn.strike(side: SideId, move: Move): Int {
    val target = side.other
    val odds = BattleConfig.CRITICAL_ODDS[minOf(move.effect.critRate, BattleConfig.CRITICAL_ODDS.lastIndex)]
    var dealt = 0
    var left = hits(move)
    while (left-- > 0 && !active(target).fainted) {
        val critical = random.nextInt(odds) == 0
        val amount = damage(
            active(side),
            active(target),
            checkNotNull(move.power),
            move.type,
            move.damageClass == "physical",
            critical,
            damageRoll(random),
        )
        dealt += hurt(target, amount, DamageSource.MOVE)
        if (critical) emit(Critical(target))
    }
    return dealt
}

private fun BattleTurn.afterDamage(side: SideId, move: Move, dealt: Int) {
    val target = side.other
    val effect = move.effect
    if (move.type == "fire" && active(target).status == Status.FREEZE && !active(target).fainted) {
        cure(target)
    }
    if (effect.drain > 0) {
        heal(side, maxOf(dealt * effect.drain / 100, 1))
    } else if (effect.drain < 0) {
        hurt(side, maxOf(dealt * -effect.drain / 100, 1), DamageSource.RECOIL)
    }
    if (effect.statChanges.isNotEmpty() && chance(if (effect.statChance == 0) 100 else effect.statChance)) {
        changeStats(if (effect.category == "damage-raise") side else target, move)
    }
    val status = statusOf(move)
    if (status != null && effect.ailmentChance > 0 && chance(effect.ailmentChance)) {
        inflict(target, status)
    }
    if (effect.flinchChance > 0 && chance(effect.flinchChance)) {
        flinched += target
    }
}
