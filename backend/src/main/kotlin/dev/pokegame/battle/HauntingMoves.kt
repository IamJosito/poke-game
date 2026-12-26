package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val ATTRACT = "attract"
internal const val GRUDGE = "grudge"
internal const val MIND_READER = "mind-reader"
internal const val OCTOLOCK = "octolock"
internal const val SPIDER_WEB = "spider-web"
internal const val TELEKINESIS = "telekinesis"
private const val ELECTRIFY = "electrify"
private const val HEAL_BLOCK = "heal-block"
private const val MIRACLE_EYE = "miracle-eye"
private const val NIGHTMARE = "nightmare"
private const val POWDER = "powder"
private const val TAR_SHOT = "tar-shot"
private const val TORMENT = "torment"

private val IDENTIFYING = setOf("foresight", "odor-sleuth")

/** Moves that leave something on the one in front, or wait for it. Mind Reader is as Lock-On */
internal val HAUNTING_MOVES = IDENTIFYING + setOf(
    ATTRACT, ELECTRIFY, GRUDGE, HEAL_BLOCK, MIRACLE_EYE, NIGHTMARE, OCTOLOCK, POWDER, SPIDER_WEB, TAR_SHOT, TELEKINESIS,
    TORMENT,
)

/** Whether the rules of [this] say by themselves when the rival uses it, instead of by its data */
internal val Move.hasOwnRules: Boolean
    get() = id in STAT_MOVES || id in GARDENING || id in CURING_MOVES || id in NATURE_MOVES || id in HAUNTING_MOVES

/** Ends of turn each one lasts, counting that of the turn it is used in */
private const val HEAL_BLOCK_TURNS = 5
private const val TELEKINESIS_TURNS = 3

/** Part of the maximum HP a nightmare, or an explosion of powder, takes */
private const val NIGHTMARE_PART = 4
private const val POWDER_PART = 4

/** Diglett and Dugtrio, which nobody can lift */
internal val TOO_DEEP = setOf(50, 51)

/** Its Ghost type, or its Dark one, and its evasion do not protect it any more */
internal val Combatant.seenThrough: Boolean get() = Volatile.IDENTIFIED in volatiles || Volatile.EYED in volatiles

/** Whether its type [own] counts for nothing against a move of [type] */
internal fun Combatant.seenThrough(own: String, type: String): Boolean =
    (own == "ghost" && (type == "normal" || type == "fighting") && Volatile.IDENTIFIED in volatiles) ||
        (own == "dark" && type == "psychic" && Volatile.EYED in volatiles)

/** What a Mental Herb also gets rid of; the short one of a Psychic Noise is not worth it */
internal val Combatant.troubled: Boolean get() = Volatile.TORMENTED in volatiles || healBlock > NOISE_TURNS

internal fun Combatant.untroubled(): Combatant =
    copy(volatiles = volatiles - Volatile.TORMENTED, healBlock = if (healBlock > NOISE_TURNS) 0 else healBlock)

/** False when it does nothing; what stops it is told here and a plain failure is not */
internal fun BattleTurn.useHauntingMove(side: SideId, move: Move): Boolean {
    val target = side.other
    val foe = active(target)
    val worked = when (move.id) {
        // Whether the two can fall in love has already been looked at
        ATTRACT -> !foe.infatuated && true.also { fallInLove(target) }
        ELECTRIFY -> (!hasActed(target) || target in arrived) && mark(target, Volatile.ELECTRIFIED, MessageKey.ELECTRIFIED)
        in IDENTIFYING -> !foe.seenThrough && mark(target, Volatile.IDENTIFIED, MessageKey.IDENTIFIED)
        MIRACLE_EYE -> !foe.seenThrough && mark(target, Volatile.EYED, MessageKey.EYED)
        GRUDGE -> mark(side, Volatile.GRUDGING, MessageKey.GRUDGE_READY)
        HEAL_BLOCK -> blockHeals(target)
        NIGHTMARE -> foe.status == Status.SLEEP && mark(target, Volatile.HAVING_NIGHTMARES, MessageKey.NIGHTMARE_STARTED)
        OCTOLOCK -> mark(target, Volatile.OCTOLOCKED, MessageKey.OCTOLOCKED)
        POWDER -> mark(target, Volatile.POWDERED, MessageKey.POWDERED)
        SPIDER_WEB -> hold(target) ?: return false
        TAR_SHOT -> tar(side, move)
        TELEKINESIS -> lift(target)
        else -> mark(target, Volatile.TORMENTED, MessageKey.TORMENTED)
    }
    if (!worked) message(MessageKey.FAILED, side)
    return worked
}

/** False when it already has it */
private fun BattleTurn.mark(side: SideId, mark: Volatile, told: MessageKey): Boolean {
    if (mark in active(side).volatiles) return false
    update(side) { it.copy(volatiles = it.volatiles + mark) }
    message(told, side)
    return true
}

private fun BattleTurn.blockHeals(target: SideId): Boolean {
    if (active(target).healBlock > 0) return false
    update(target) { it.copy(healBlock = HEAL_BLOCK_TURNS) }
    emit(Message(MessageKey.HEAL_BLOCKED, target, amount = HEAL_BLOCK_TURNS))
    return true
}

/** The tar slows it down each time, but only covers it once */
private fun BattleTurn.tar(side: SideId, move: Move): Boolean {
    val target = side.other
    val slowed = active(target).stage(Stat.SPEED)
    changeStats(target, move, side)
    val covered = mark(target, Volatile.TARRED, MessageKey.TARRED)
    return covered || active(target).stage(Stat.SPEED) < slowed
}

/** It cannot lift who has been brought down by a move */
private fun BattleTurn.lift(target: SideId): Boolean {
    val foe = active(target)
    if (foe.lifted > 0 || foe.pulledDown) return false
    update(target) { it.copy(lifted = TELEKINESIS_TURNS) }
    message(MessageKey.LIFTED, target)
    return true
}

/** Whether the powder that covers [side] blows up as it is about to use [move]. Heavy rain puts out the fire before */
internal fun BattleTurn.blownUp(side: SideId, move: Move): Boolean {
    val user = active(side)
    if (Volatile.POWDERED !in user.volatiles || move.type != "fire") return false
    if (move.damageClass != "status" && conditions.weather == Weather.HEAVY_RAIN) return false
    message(MessageKey.POWDER_EXPLODED, side)
    hurt(side, maxOf((user.stats.hp + POWDER_PART / 2) / POWDER_PART, 1), DamageSource.POWDER)
    return true
}

/** The move that has just knocked out [side], which held a grudge, is left without PP */
internal fun BattleTurn.holdGrudge(side: SideId) {
    val other = side.other
    val killer = active(other)
    if (Volatile.GRUDGING !in active(side).volatiles || side !in knockedOut || killer.fainted) return
    val move = killer.moves.firstOrNull { it.id == killer.lastMove } ?: return
    update(other) { foe -> foe.copy(moves = foe.moves.map { if (it.id == move.id) it.copy(pp = 0) else it }) }
    emit(Message(MessageKey.GRUDGED, other, move = move.id))
}

/** Whether it is losing HP to a nightmare */
internal val Combatant.dreaming: Boolean
    get() = Volatile.HAVING_NIGHTMARES in volatiles && status == Status.SLEEP && !fainted

internal fun BattleTurn.dreamBadly(side: SideId) {
    if (active(side).dreaming) hurt(side, maxOf(active(side).stats.hp / NIGHTMARE_PART, 1), DamageSource.NIGHTMARE)
}

/** At the end of a turn, an Octolock lowers the defenses of who is in it */
internal fun BattleTurn.squeeze(side: SideId) {
    if (Volatile.OCTOLOCKED !in active(side).volatiles || active(side).fainted) return
    message(MessageKey.OCTOLOCK_SQUEEZES, side)
    boost(side, listOf(Stat.DEFENSE to -1, Stat.SPECIAL_DEFENSE to -1), side.other)
}

private fun Combatant.attacksOf(type: String): Boolean =
    moves.map { Pokedex.move(it.id) }.any { it.damageClass != "status" && it.type == type }

/** The types of the attacks each one lets through, by the type of the target it is for */
private fun Combatant.gainsAgainst(foe: Combatant, move: Move): Boolean = if (move.id == MIRACLE_EYE) {
    "dark" in foe.types && attacksOf("psychic")
} else {
    "ghost" in foe.types && (attacksOf("normal") || attacksOf("fighting"))
}

/** Whether there is no use at all in the rival using [move], one of this file, now */
internal fun pointlessToHaunt(state: BattleState, move: Move): Boolean {
    if (move.id !in HAUNTING_MOVES) return false
    val self = state.rival.current
    val foe = state.player.current
    val marks = foe.volatiles
    return outOfReach(move, self, foe) || when (move.id) {
        ATTRACT -> foe.infatuated || foe.abilityAgainst(self) == "oblivious"
        // It has to get ahead of the foe
        ELECTRIFY -> state.speedOf(SideId.RIVAL) <= state.speedOf(SideId.PLAYER)
        in IDENTIFYING, MIRACLE_EYE -> foe.seenThrough || (foe.stage(Stat.EVASION) <= 0 && !self.gainsAgainst(foe, move))
        GRUDGE -> false
        HEAL_BLOCK -> foe.healBlock > 0
        NIGHTMARE -> foe.status != Status.SLEEP || Volatile.HAVING_NIGHTMARES in marks || foe.ability == "magic-guard"
        OCTOLOCK -> Volatile.OCTOLOCKED in marks
        POWDER -> !foe.attacksOf("fire") || foe.ability == "overcoat"
        SPIDER_WEB -> state.trapped(SideId.PLAYER) || foe.carries(SHED_SHELL) ||
            (state.player.bench.isEmpty() && !state.rules.canFlee)
        TAR_SHOT -> Volatile.TARRED in marks && foe.stage(Stat.SPEED) <= -BattleConfig.MAX_STAGE
        TELEKINESIS -> foe.lifted > 0 || foe.pulledDown
        else -> Volatile.TORMENTED in marks
    }
}

/** Whether a rival that thinks finds [move], which is not [pointlessToHaunt], worth a turn */
internal fun worthwhileToHaunt(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val last = foe.lastUsed?.takeIf { it != BattleConfig.STRUGGLE }?.let(Pokedex::move)
    val shaky = self.moves.map { Pokedex.move(it.id) }.any { !it.knocksOut && it.power != null && (it.accuracy ?: 100) <= 70 }
    return when (move.id) {
        ATTRACT, NIGHTMARE, OCTOLOCK, TORMENT, in IDENTIFYING, MIRACLE_EYE -> true
        ELECTRIFY -> effectiveness("electric", self.types) == 0.0 || self.ability in setOf("volt-absorb", "lightning-rod")
        HEAL_BLOCK -> foe.moves.any { MoveFlags.has(it.id, "heal") } || foe.seeds(self)
        POWDER -> last?.type == "fire"
        SPIDER_WEB -> foe.wearsOut || foe.perish > 0
        TAR_SHOT -> Volatile.TARRED !in foe.volatiles &&
            (self.attacksOf("fire") || state.speedOf(SideId.RIVAL) < state.speedOf(SideId.PLAYER))
        TELEKINESIS -> shaky
        // Only when it is about to fall
        else -> false
    }
}

/** Whether it recovers what a Leech Seed takes from [other], or by itself */
private fun Combatant.seeds(other: Combatant): Boolean = other.seeded || aquaRing || rooted
