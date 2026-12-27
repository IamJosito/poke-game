package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val BIDE = "bide"
internal const val ME_FIRST = "me-first"
internal const val PURSUIT = "pursuit"
internal const val PRESENT = "present"
internal const val DOOM_DESIRE = "doom-desire"
internal const val SYNCHRONOISE = "synchronoise"
private const val BEAK_BLAST = "beak-blast"
private const val SHELL_TRAP = "shell-trap"
private const val THUNDERCLAP = "thunderclap"
private const val UPPER_HAND = "upper-hand"
private const val FIRST_IMPRESSION = "first-impression"

/** They strike two turns after being used */
internal val FORESEEN = setOf(BattleConfig.FUTURE_SIGHT, DOOM_DESIRE)

/** They give back half as much again of the last hit of the turn, of any class */
internal val RETURNING = setOf("metal-burst", "comeuppance")

/** Nobody may choose them right after having used them */
internal val NOT_TWICE = setOf("blood-moon", "gigaton-hammer")

/** Only the first turn after coming out */
internal val OPENING = setOf("fake-out", FIRST_IMPRESSION, MAT_BLOCK)

/** Those Me First cannot get ahead of */
private val NOT_BY_ME_FIRST = setOf(
    "belch", "blazing-torque", "combat-torque", COUNTER, "covet", "focus-punch", "magical-torque", ME_FIRST, "mirror-coat",
    "noxious-torque", "thief", "wicked-torque", BEAK_BLAST, SHELL_TRAP, BattleConfig.STRUGGLE,
) + RETURNING

/** The turns it only takes hits after the one it is used in */
private const val BIDE_TURNS = 1

/** What Present turns out to be, out of 10: it heals, or how strong it is */
private const val PRESENT_ODDS = 10
private const val HEALING_PRESENTS = 2
private val PRESENT_POWERS = listOf(40, 40, 40, 40, 80, 80, 80, 120)

/** With those that heal as if they did nothing */
internal val USUAL_PRESENT = PRESENT_POWERS.sum() / PRESENT_ODDS

/** The first turn of a Bide */
internal fun BattleTurn.startBiding(side: SideId) {
    message(MessageKey.BIDING, side)
    update(side) { it.copy(lock = Lock(LockKind.BIDE, BIDE, BIDE_TURNS), bide = 0, usedMoves = it.usedMoves + BIDE) }
}

/** Whether [side] goes on taking hits this turn too, instead of giving them back */
internal fun BattleTurn.keepsBiding(side: SideId, lock: Lock): Boolean {
    val waits = lock.turns > 0
    update(side) { it.copy(lock = if (waits) lock.copy(turns = lock.turns - 1) else null) }
    if (waits) message(MessageKey.BIDING, side)
    return waits
}

/** Before anybody moves, those of [sides] that are to use Beak Blast or Shell Trap get ready for the hits */
internal fun BattleTurn.getReady(sides: List<SideId>) {
    for (side in sides) {
        val user = active(side)
        val (mark, told) = when ((actions[side] as? Action.UseMove)?.move) {
            BEAK_BLAST -> Volatile.HEATED to MessageKey.HEATING_BEAK
            SHELL_TRAP -> Volatile.TRAP_SET to MessageKey.SETTING_TRAP
            else -> continue
        }
        if (user.fainted || side in done || mark in user.volatiles) continue
        update(side) { it.copy(volatiles = it.volatiles + mark) }
        message(told, side)
    }
}

/** Once it has had its turn, nothing is left of what it got ready */
internal fun BattleTurn.standDown(side: SideId) {
    if (active(side).volatiles.none { it.readying }) return
    update(side) { it.copy(volatiles = it.volatiles.filterNot { mark -> mark.readying }.toSet()) }
}

/** A [hit] burns who touches a hot beak, and sets off a trap if it is physical */
internal fun BattleTurn.meetReady(side: SideId, hit: Hit) {
    val holder = active(side)
    if (Volatile.HEATED in holder.volatiles && touches(active(hit.attacker), hit.move)) {
        inflict(hit.attacker, Status.BURN, from = side)
    }
    if (Volatile.TRAP_SET in holder.volatiles && hit.physical) {
        update(side) { it.copy(volatiles = it.volatiles + Volatile.TRAP_SPRUNG) }
    }
}

/** The move [side] is about to use in this turn, if it has yet to move and is going to use one */
private fun BattleTurn.upcoming(side: SideId): String? {
    val action = actions[side] as? Action.UseMove ?: return null
    val user = active(side)
    if (side in done || side in dragged || user.fainted || user.lock?.kind == LockKind.RECHARGE) return null
    return if (action.move == BattleConfig.STRUGGLE) action.move else user.repeating?.move ?: action.move
}

/** Whether what [side] has in front of it now, or has been through in this turn, keeps [move] from working */
internal fun BattleTurn.mistimed(side: SideId, move: Move): Boolean = when (move.id) {
    in RETURNING -> struck[side] == null
    BIDE -> active(side).bide == 0
    // The one it had taken up is no longer there
    SKY_DROP -> !active(side.other).aloft
    SHELL_TRAP -> Volatile.TRAP_SPRUNG !in active(side).volatiles
    THUNDERCLAP -> upcoming(side.other).let {
        it == null || (it != BattleConfig.STRUGGLE && it != ME_FIRST && Pokedex.move(it).damageClass == "status")
    }
    UPPER_HAND -> upcoming(side.other).let {
        it == null || it == BattleConfig.STRUGGLE ||
            !Pokedex.move(it).usedBy(active(side.other), active(side), conditions).rushing
    }
    else -> false
}

private val Move.rushing: Boolean get() = priority > 0 && damageClass != "status"

/** What is told when [mistimed] stops [move] */
internal fun failureOf(move: Move): MessageKey =
    if (move.id == SHELL_TRAP) MessageKey.TRAP_UNSPRUNG else MessageKey.FAILED

/** The attack the one in front of [side] is about to use, if Me First can get ahead of it */
internal fun BattleTurn.outrun(side: SideId): String? =
    upcoming(side.other)?.takeIf { it !in NOT_BY_ME_FIRST && Pokedex.move(it).damageClass != "status" }

/** Whether the one in front of [side], which is about to leave, has chosen Pursuit and can still use it */
internal fun BattleTurn.chased(side: SideId): Boolean =
    !active(side).fainted && !active(side.other).fainted && upcoming(side.other) == PURSUIT

/** The power of a Present, or null when it heals */
internal fun BattleTurn.unwrap(): Int? = PRESENT_POWERS.getOrNull(random.nextInt(PRESENT_ODDS) - HEALING_PRESENTS)

/** A Present that heals a quarter of the HP. False when there is nothing to heal, or a Substitute in the way */
internal fun BattleTurn.healWithPresent(side: SideId, target: SideId, move: Move): Boolean =
    (!covered(side, move) && heal(target, maxOf((active(target).stats.hp + 2) / 4, 1)))
        .also { if (!it) message(MessageKey.NO_EFFECT, target) }

private fun Combatant.attacks(): List<Move> = moves.map { Pokedex.move(it.id) }.filter { it.damageClass != "status" }

/** Whether there is no use at all in the rival using [move] now, for when it would come */
internal fun pointlessByTime(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val faster = state.outspeeds(SideId.RIVAL)
    return when (move.id) {
        BIDE, THUNDERCLAP -> foe.attacks().isEmpty()
        in RETURNING -> faster || foe.attacks().isEmpty()
        SHELL_TRAP -> foe.attacks().none { it.damageClass == "physical" }
        ME_FIRST -> !state.getsAhead(move) || foe.attacks().none { it.id !in NOT_BY_ME_FIRST }
        UPPER_HAND -> foe.attacks().none { it.usedBy(foe, self, state.conditions()).rushing }
        FIRST_IMPRESSION -> self.acted
        MAT_BLOCK -> self.acted || !state.getsAhead(move) || foe.attacks().isEmpty()
        DOOM_DESIRE -> SideId.PLAYER in state.futures
        STEEL_ROLLER -> state.terrain == null
        else -> false
    }
}

/** Whether the rival cannot count on the damage of [move], as it depends on what the foe does */
internal fun unsure(state: BattleState, move: Move): Boolean = when (move.id) {
    BIDE, SHELL_TRAP, in RETURNING -> true
    DOOM_DESIRE -> SideId.PLAYER in state.futures
    UPPER_HAND -> {
        val foe = state.player.current
        foe.lastUsed?.takeIf { it != BattleConfig.STRUGGLE }
            ?.let { Pokedex.move(it).usedBy(foe, state.rival.current, state.conditions()).rushing } != true
    }
    else -> false
}

/** Whether [move], one that gives hits back whatever their class or waits for a physical one, answers to [last] */
internal fun givesBack(move: Move, last: Move): Boolean = when (move.id) {
    BIDE, in RETURNING -> last.damageClass != "status"
    SHELL_TRAP -> last.damageClass == "physical"
    else -> false
}
