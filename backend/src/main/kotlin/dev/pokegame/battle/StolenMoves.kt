package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val MAGIC_COAT = "magic-coat"
internal const val SNATCH = "snatch"

private fun returnable(move: Move): Boolean = MoveFlags.has(move.id, "reflectable")

private fun stealable(move: Move): Boolean = MoveFlags.has(move.id, "snatch")

/** Until the turn ends, or it leaves */
internal fun BattleTurn.wearCoat(side: SideId): Boolean {
    coated += side
    message(MessageKey.COAT_UP, side)
    return true
}

internal fun BattleTurn.lieInWait(side: SideId): Boolean {
    snatching += side
    message(MessageKey.LYING_IN_WAIT, side)
    return true
}

/** [side] uses the [move] of the other one, which costs it nothing and nobody can give back or steal again */
private fun BattleTurn.useAsOwn(side: SideId, move: Move) {
    emit(MoveUsed(side, move.id, called = true))
    if (performed(side, move, firstTurn = false, taken = true)) sprayThroat(side, move)
}

/** Whether the ability of [target] gives [move] back to [user], which it does not while it is out of reach */
internal fun bounces(move: Move, user: Combatant, target: Combatant): Boolean =
    returnable(move) && !hidden(target) && target.rulesAgainst(user)?.bounces == true

/** The Magic Coat in front, or its ability, gives [move] back to [side]; false when there is none, or it is not one it can */
internal fun BattleTurn.givenBack(side: SideId, move: Move): Boolean {
    val other = side.other
    val coat = other in coated && returnable(move)
    if (active(other).fainted || (!coat && !bounces(move, active(side), active(other)))) return false
    if (!coat) announce(other)
    // For who has used it, it has not failed
    stoppedByGuard += side
    emit(Message(MessageKey.GIVEN_BACK, other, move = move.id))
    useAsOwn(other, move)
    return true
}

/** The one in front was waiting for a [move] like this one of [side], and has it for itself. Only the first of the turn */
internal fun BattleTurn.snatched(side: SideId, move: Move): Boolean {
    val other = side.other
    if (other !in snatching || active(other).fainted || active(other).aloft || !stealable(move)) return false
    snatching -= other
    stoppedByGuard += side
    emit(Message(MessageKey.SNATCHED, other, move = move.id))
    useAsOwn(other, move)
    return true
}

/** The moves of the foe a Magic Coat or a Snatch would be for */
private fun Combatant.takeable(move: Move): List<Move> =
    moves.map { Pokedex.move(it.id) }.filter { if (move.id == MAGIC_COAT) returnable(it) else stealable(it) }

internal fun pointlessToTake(state: BattleState, move: Move): Boolean =
    ((move.id == MAGIC_COAT || move.id == SNATCH) && state.player.current.takeable(move).isEmpty()) ||
        (move.id == MAGIC_COAT && state.rival.current.rules?.bounces == true) ||
        bounces(move, state.rival.current, state.player.current)

/** Whether it has just used one, or has little else to do */
internal fun worthwhileToTake(state: BattleState, move: Move): Boolean {
    val foe = state.player.current
    val takeable = foe.takeable(move)
    return takeable.any { it.id == foe.lastUsed } || takeable.size * 2 > foe.moves.size
}
