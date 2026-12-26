package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val PRANKSTER = "prankster"

/** The abilities that take a type in, which the rival does not use on them */
private val HEEDED = setOf("dry-skin", "flash-fire", "lightning-rod", "sap-sipper", "volt-absorb", "water-absorb")

/** [side] has [chosen] a move; if it is a status one, its Prankster has made it go before */
internal fun BattleTurn.hurry(side: SideId, chosen: String) {
    if (active(side).ability != PRANKSTER || chosen == BattleConfig.STRUGGLE) return
    if (Pokedex.move(chosen).damageClass == "status") update(side) { it.copy(volatiles = it.volatiles + Volatile.EAGER) }
}

/** Whether nothing the Prankster of [from] has hurried does anything to [side], for being of the Dark type */
internal fun BattleTurn.seesThrough(side: SideId, from: SideId): Boolean =
    Volatile.EAGER in active(from).volatiles && active(from).ability == PRANKSTER && "dark" in active(side).types

/** Whether the ability of [foe] takes [move] in */
internal fun takesIn(move: Move, self: Combatant, foe: Combatant): Boolean =
    foe.abilityAgainst(self) in HEEDED && foe.rules?.immuneTo?.invoke(move, foe) == true

/** The stages [move] would add up to for who has an ability that multiplies them by [stages] */
private fun Move.total(stages: Int): Int = effect.statChanges.sumOf { it.change } * stages

/** Whether there is no use at all in the rival using [move], which is as it would use it, for the ability of one of the two */
internal fun pointlessByAbility(state: BattleState, move: Move): Boolean {
    if (move.damageClass != "status") return false
    val self = state.rival.current
    val foe = state.player.current
    val onlyStats = move.effect.statChanges.isNotEmpty() && move.effect.ailment == null && move.effect.healing == 0 &&
        !move.hasOwnRules
    if (targetsSelf(move, self)) return onlyStats && move.total(1) > 0 && self.changed(1) < 0
    if (move.id == CURSE) return false
    if (move.id == "memento") return foe.unshakeable(self) && foe.changed(1) < 0
    if (!move.aimed) return false
    val hurried = self.ability == PRANKSTER && ("dark" in foe.types || state.conditions().stops(move, foe))
    val raises = onlyStats && move.total(1) < 0 && (foe.rulesAgainst(self)?.stages ?: 1) < 0
    return hurried || raises || takesIn(move, self, foe)
}

/** Whether the stats [move] takes from its user go up instead, and still can */
internal fun growsBy(move: Move, self: Combatant): Boolean =
    self.changed(1) < 0 && move.effect.category == "damage-raise" && move.total(1) < 0 &&
        move.effect.statChanges.any { change -> self.canChange(Stat.entries.first { it.id == change.stat }, change.change) }
