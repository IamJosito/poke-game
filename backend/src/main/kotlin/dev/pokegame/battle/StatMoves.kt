package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.SubstituteChanged
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock

internal const val CAPTIVATE = "captivate"
internal const val PAIN_SPLIT = "pain-split"
internal const val STRENGTH_SAP = "strength-sap"
private const val AUTOTOMIZE = "autotomize"
private const val CLANGOROUS_SOUL = "clangorous-soul"
private const val FILLET_AWAY = "fillet-away"
private const val FLOWER_SHIELD = "flower-shield"
private const val ROTOTILLER = "rototiller"
private const val GEAR_UP = "gear-up"
private const val HEART_SWAP = "heart-swap"
private const val NO_RETREAT = "no-retreat"
private const val TAKE_HEART = "take-heart"
private const val TIDY_UP = "tidy-up"
private const val TOPSY_TURVY = "topsy-turvy"
private const val VENOM_DRENCH = "venom-drench"
private const val GUARD_SPLIT = "guard-split"
private const val POWER_SPLIT = "power-split"
private const val SPEED_SWAP = "speed-swap"

/** They swap the Attack and the Defense of their user */
private val TRICKS = setOf("power-shift", "power-trick")

/** They reach the Grass types that are out, on both sides */
internal val GARDENING = setOf(FLOWER_SHIELD, ROTOTILLER)

/** Moves that change the stats in their own way, or swap and share them, or the HP. Those of [GARDENING] are apart */
internal val STAT_MOVES = TRICKS + setOf(
    AUTOTOMIZE, CAPTIVATE, CLANGOROUS_SOUL, FILLET_AWAY, GEAR_UP, HEART_SWAP, NO_RETREAT, TAKE_HEART, TIDY_UP, TOPSY_TURVY,
    VENOM_DRENCH, GUARD_SPLIT, POWER_SPLIT, SPEED_SWAP, PAIN_SPLIT, STRENGTH_SAP,
)

/** The weight, in hectograms, Autotomize takes away each time */
private const val SHED_WEIGHT = 1000

/** Percent of the maximum HP */
private const val SOUL_COST = 33
private const val FILLET_COST = 50

/** Those for whom Gear Up works */
private val GEARED = setOf("plus", "minus")

private val POISONED = setOf(Status.POISON, Status.BAD_POISON)

internal fun StatBlock.tricked(): StatBlock = copy(attack = defense, defense = attack)

/** Whether [move] does nothing to [target] for what it is, however well it is aimed */
internal fun outOfReach(move: Move, user: Combatant, target: Combatant): Boolean = when (move.id) {
    ATTRACT, CAPTIVATE -> !opposite(user, target)
    OCTOLOCK, SPIDER_WEB -> "ghost" in target.types
    TELEKINESIS -> (target.transformed?.pokemonId ?: target.pokemon.pokemonId) in TOO_DEEP
    else -> false
}

/** False when it does nothing; what stops it is told here and a plain failure is not */
internal fun BattleTurn.useStatMove(side: SideId, move: Move): Boolean {
    val target = side.other
    val worked = when (move.id) {
        AUTOTOMIZE -> shedWeight(side, move)
        CAPTIVATE -> moves(target, move, side)
        CLANGOROUS_SOUL -> giveUpFor(side, move, SOUL_COST) ?: return false
        FILLET_AWAY -> giveUpFor(side, move, FILLET_COST) ?: return false
        GEAR_UP -> active(side).ability in GEARED && moves(side, move, side)
        HEART_SWAP -> swapStages(side, Stat.entries.toSet(), MessageKey.STATS_SWAPPED)
        NO_RETREAT -> stand(side, move)
        TAKE_HEART -> {
            val raised = moves(side, move, side)
            val ailing = active(side).ailing
            cure(side)
            raised || ailing
        }
        TIDY_UP -> tidyUp(side, move)
        TOPSY_TURVY -> invert(target)
        VENOM_DRENCH -> active(target).status in POISONED && moves(target, move, side)
        GUARD_SPLIT -> share(side, MessageKey.GUARD_SPLIT) { mine, other ->
            mine.copy(
                defense = (mine.defense + other.defense) / 2,
                specialDefense = (mine.specialDefense + other.specialDefense) / 2,
            )
        }
        POWER_SPLIT -> share(side, MessageKey.POWER_SPLIT) { mine, other ->
            mine.copy(
                attack = (mine.attack + other.attack) / 2,
                specialAttack = (mine.specialAttack + other.specialAttack) / 2,
            )
        }
        SPEED_SWAP -> share(side, MessageKey.SPEED_SWAPPED) { mine, other -> mine.copy(speed = other.speed) }
        PAIN_SPLIT -> splitPain(side)
        STRENGTH_SAP -> sapStrength(side)
        else -> trick(side)
    }
    if (!worked) message(MessageKey.FAILED, side)
    return worked
}

/** Whether what [move] of [from] does to the stats of [side] has really moved any of them */
private fun BattleTurn.moves(side: SideId, move: Move, from: SideId): Boolean {
    val told = events.size
    changeStats(side, move, from)
    return events.drop(told).any { it is StatChanged && it.side == side && it.change != 0 }
}

private fun BattleTurn.shedWeight(side: SideId, move: Move): Boolean {
    if (!active(side).canRaise(Stat.SPEED)) return false
    changeStats(side, move, side)
    // There is always some weight left
    if (active(side).fullWeight > 1) {
        update(side) { it.copy(shed = it.shed + SHED_WEIGHT) }
        message(MessageKey.WEIGHT_LOST, side)
    }
    return true
}

private fun Combatant.canGiveUp(percent: Int): Boolean = hp * 100 > stats.hp * percent && stats.hp > 1

/** It pays with HP for its stats, and only if some of them can go up; null when none does, which is told by them */
private fun BattleTurn.giveUpFor(side: SideId, move: Move, percent: Int): Boolean? {
    if (!active(side).canGiveUp(percent)) return false
    if (!moves(side, move, side)) return null
    hurt(side, maxOf(active(side).stats.hp * percent / 100, 1), DamageSource.SACRIFICE, direct = true)
    return true
}

/** It can no longer leave, and so it cannot do it again; one that already could not may go on using it */
private fun BattleTurn.stand(side: SideId, move: Move): Boolean {
    if (Volatile.CORNERED in active(side).volatiles) return false
    changeStats(side, move, side)
    val user = active(side)
    if (!user.held && Volatile.OCTOLOCKED !in user.volatiles && "ghost" !in user.types) {
        update(side) { it.copy(volatiles = it.volatiles + Volatile.CORNERED) }
        message(MessageKey.NO_RETREAT, side)
    }
    return true
}

/** Whether there is something on the field for a Tidy Up to take away */
private fun BattleState.untidy(): Boolean =
    SideId.entries.any { side(it).hazards.isNotEmpty() || team(it).current.substitute > 0 }

/** The hazards and the Substitutes of both sides are gone */
private fun BattleTurn.tidyUp(side: SideId, move: Move): Boolean {
    val untidy = state.untidy()
    for (one in SideId.entries) {
        if (active(one).substitute > 0) {
            update(one) { it.copy(substitute = 0) }
            emit(SubstituteChanged(one, SubstitutePhase.BROKEN))
        }
        sweepHazards(one)
    }
    if (untidy) message(MessageKey.TIDIED_UP, side)
    return moves(side, move, side) || untidy
}

private fun BattleTurn.invert(target: SideId): Boolean {
    val stages = active(target).stages
    if (stages.values.all { it == 0 }) return false
    setStages(target, stages.mapValues { -it.value })
    message(MessageKey.STATS_INVERTED, target)
    return true
}

/** Each of the two gets the stats that [mix] makes of its own and those of the other, until it leaves */
private fun BattleTurn.share(side: SideId, told: MessageKey, mix: (StatBlock, StatBlock) -> StatBlock): Boolean {
    val mine = active(side).stats
    val other = active(side.other).stats
    update(side) { it.altered { mix(mine, other) } }
    update(side.other) { it.altered { mix(other, mine) } }
    message(told, side)
    return true
}

private fun BattleTurn.trick(side: SideId): Boolean {
    update(side) { user ->
        val tricked = Volatile.TRICKED in user.volatiles
        user.altered(StatBlock::tricked)
            .copy(volatiles = if (tricked) user.volatiles - Volatile.TRICKED else user.volatiles + Volatile.TRICKED)
    }
    message(MessageKey.ATTACK_AND_DEFENSE_SWAPPED, side)
    return true
}

/** Neither a damage nor something that heals, so nothing gets in its way */
private fun BattleTurn.splitPain(side: SideId): Boolean {
    val half = maxOf((active(side).hp + active(side.other).hp) / 2, 1)
    message(MessageKey.PAIN_SPLIT, side)
    for (one in listOf(side.other, side)) {
        val before = active(one).hp
        val after = minOf(half, active(one).stats.hp)
        if (after == before) continue
        update(one) { it.copy(hp = after) }
        emit(
            if (after < before) {
                BattleEvent.Damage(one, before - after, after, DamageSource.PAIN_SPLIT)
            } else {
                BattleEvent.Heal(one, after - before, after)
            },
        )
    }
    return true
}

/** The Attack of this one as its stages leave it */
private val Combatant.strength: Int
    get() = stage(Stat.ATTACK).let { stats.attack * (2 + maxOf(it, 0)) / (2 + maxOf(-it, 0)) }

/** It recovers as much as the Attack of the target, which falls afterwards */
private fun BattleTurn.sapStrength(side: SideId): Boolean {
    val target = side.other
    val foe = active(target)
    if (foe.stage(Stat.ATTACK) <= -BattleConfig.MAX_STAGE) return false
    boost(target, listOf(Stat.ATTACK to -1), side)
    val moved = active(target).stage(Stat.ATTACK) != foe.stage(Stat.ATTACK)
    val amount = fed(side, foe.strength)
    if (foe.ability == "liquid-ooze") {
        announce(target)
        hurt(side, amount, DamageSource.ABILITY)
        return true
    }
    return heal(side, amount) || moved
}

private val Combatant.blooming: Boolean get() = !fainted && "grass" in types

/** One of [GARDENING]. Those in the air are only out of the reach of Rototiller */
internal fun BattleTurn.tendPlants(side: SideId, move: Move): Boolean {
    val order = listOf(side, side.other).filter { !active(it).fainted }
    val airborne = if (move.id == ROTOTILLER) order.filterNot { active(it).grounded } else emptyList()
    airborne.forEach { message(MessageKey.NO_EFFECT, it) }
    val plants = (order - airborne.toSet()).filter { active(it).blooming }
    val grown = plants.map { moves(it, move, side) }
    val worked = grown.any { it } || airborne.isNotEmpty()
    if (!worked) message(MessageKey.FAILED, side)
    return worked
}

private fun Move.raises(self: Combatant): Boolean =
    effect.statChanges.any { change -> self.gains(Stat.entries.first { it.id == change.stat }) }

private val Combatant.attacks: List<Move> get() = moves.map { Pokedex.move(it.id) }.filter { it.damageClass != "status" }

private val Combatant.hitsPhysically: Boolean get() = attacks.any { it.damageClass == "physical" }

private val StatBlock.toughness: Int get() = defense + specialDefense
private val StatBlock.power: Int get() = attack + specialAttack

/** Whether nothing [by] does can lower the stats of this one, which with Contrary even go up */
internal fun Combatant.unshakeable(by: Combatant): Boolean =
    ability == "clear-body" || ability == "white-smoke" || carries(CLEAR_AMULET) || (rulesAgainst(by)?.stages ?: 1) < 0

/** Whether there is no use at all in the rival using [move], one of this file, now */
internal fun pointlessToAlter(state: BattleState, move: Move): Boolean {
    if (move.id !in STAT_MOVES && move.id !in GARDENING) return false
    val self = state.rival.current
    val foe = state.player.current
    return outOfReach(move, self, foe) || when (move.id) {
        CAPTIVATE -> foe.stage(Stat.SPECIAL_ATTACK) <= -BattleConfig.MAX_STAGE || foe.unshakeable(self) || foe.ability == "oblivious"
        CLANGOROUS_SOUL -> !self.canGiveUp(SOUL_COST) || !move.raises(self)
        FILLET_AWAY -> !self.canGiveUp(FILLET_COST) || !move.raises(self)
        FLOWER_SHIELD -> !self.blooming || !move.raises(self)
        ROTOTILLER -> !self.blooming || !self.grounded || !move.raises(self)
        GEAR_UP -> self.ability !in GEARED || !move.raises(self)
        HEART_SWAP -> foe.stages.values.sum() <= self.stages.values.sum()
        NO_RETREAT -> Volatile.CORNERED in self.volatiles || !move.raises(self)
        TAKE_HEART -> self.status == null && !move.raises(self)
        TIDY_UP -> !state.untidy() && !move.raises(self)
        TOPSY_TURVY -> foe.stages.values.sum() <= 0
        VENOM_DRENCH -> foe.status !in POISONED || foe.unshakeable(self)
        GUARD_SPLIT -> foe.stats.toughness <= self.stats.toughness
        POWER_SPLIT -> foe.stats.power <= self.stats.power
        SPEED_SWAP -> if (state.reversed) foe.stats.speed >= self.stats.speed else foe.stats.speed <= self.stats.speed
        PAIN_SPLIT -> foe.hp <= self.hp
        STRENGTH_SAP -> foe.stage(Stat.ATTACK) <= -BattleConfig.MAX_STAGE || foe.ability == "liquid-ooze"
        AUTOTOMIZE -> !self.gains(Stat.SPEED)
        // Its strongest side has to be the other one
        else -> self.stats.defense <= self.stats.attack || !self.hitsPhysically
    }
}

/** Whether a rival that thinks finds [move], which is not [pointlessToAlter], worth a turn */
internal fun worthwhileToAlter(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val healthy = self.hp * 4 > self.stats.hp * 3
    return when (move.id) {
        AUTOTOMIZE -> !state.reversed && state.outspeeds(SideId.PLAYER)
        CAPTIVATE -> foe.stage(Stat.SPECIAL_ATTACK) > -2 && foe.attacks.any { it.damageClass == "special" }
        CLANGOROUS_SOUL, FILLET_AWAY -> healthy && self.stages.values.sum() <= 0
        in GARDENING -> !foe.blooming && self.stages.values.sum() <= 1
        GEAR_UP, NO_RETREAT -> self.stages.values.sum() <= 0
        TAKE_HEART -> self.status != null || self.stages.values.sum() <= 0
        TIDY_UP -> self.substitute == 0 &&
            (foe.substitute > 0 || state.side(SideId.RIVAL).hazards.isNotEmpty() || self.stages.values.sum() <= 0)
        HEART_SWAP -> foe.stages.values.sum() - self.stages.values.sum() >= 2
        TOPSY_TURVY -> foe.stages.values.sum() >= 2
        VENOM_DRENCH -> foe.stages.values.sum() > -3
        // Not for a little
        GUARD_SPLIT -> foe.stats.toughness * 4 >= self.stats.toughness * 5
        POWER_SPLIT -> foe.stats.power * 4 >= self.stats.power * 5
        SPEED_SWAP -> state.outspeeds(SideId.PLAYER)
        PAIN_SPLIT -> foe.hp - self.hp >= self.stats.hp / 2
        STRENGTH_SAP -> self.hp * 4 <= self.stats.hp * 3 && self.healBlock == 0
        else -> self.stats.defense * 4 >= self.stats.attack * 5
    }
}
