package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val PRANKSTER = "prankster"

/** [side] has [chosen] a move; if it is a status one, its Prankster has made it go before */
internal fun BattleTurn.hurry(side: SideId, chosen: String) {
    if (active(side).ability != PRANKSTER || chosen == BattleConfig.STRUGGLE) return
    if (Pokedex.move(chosen).damageClass != "status") return
    update(side) { it.copy(volatiles = it.volatiles + Volatile.EAGER) }
    // Being slower, it should not have gone before
    if (!hasActed(side.other) && !state.outspeeds(side)) learn(side)
}

/** Whether nothing the Prankster of [from] has hurried does anything to [side], for being of the Dark type */
internal fun BattleTurn.seesThrough(side: SideId, from: SideId): Boolean =
    Volatile.EAGER in active(from).volatiles && active(from).ability == PRANKSTER && "dark" in active(side).types

/** Whether the ability of [foe] keeps [move] from doing anything to it */
internal fun takesIn(move: Move, self: Combatant, foe: Combatant, weather: Weather? = null): Boolean {
    val ability = foe.abilityAgainst(self)
    if (move.id == THOUSAND_ARROWS && ability == "levitate") return false
    return ABILITIES[ability]?.takes(move, self, foe, weather) == true
}

/**
 * Whether [move] would do nothing at all to [foe], for its types or for its ability, as far as [foe] shows it.
 * What it is weak or strong against does not matter
 */
internal fun ineffective(move: Move, user: Combatant, foe: Combatant, conditions: Conditions): Boolean {
    val self = user.wielding(move)
    if (move.id == NATURE_POWER) {
        return ineffective(Pokedex.move(naturalMove(conditions.terrain)).usedBy(self, foe, conditions), user, foe, conditions)
    }
    if (move.damageClass != "status") return multiplierOf(move, self, foe, conditions.weather) == 0.0 || takesIn(move, self, foe, conditions.weather)
    if (targetsSelf(move, self) || !move.aimed) return false
    val status = statusOf(move)
    val shocked = status != null && Pokedex.move(move.id).type == "electric" && multiplierOf(move, self, foe) == 0.0
    val immune = status != null && move.effect.statChanges.isEmpty() && foe.immuneByType(status)
    return shocked || immune || takesIn(move, self, foe)
}

/**
 * The battle with what the ability of the player hides from who has not [seen] it, or does not care for it.
 * Not being able to leave is something anybody notices
 */
internal fun BattleState.readBy(seen: Boolean): BattleState {
    val foe = player.current
    val read = seen && foe.baseAbility in foe.seenAbilities
    return if (read || trappedByAbility(SideId.RIVAL)) this else copy(player = player.with(foe.unread()))
}

/** The speed of the first one to move is noticed when it is its ability that has made it go before */
internal fun BattleTurn.noticeSpeed(first: SideId) {
    if (!state.outspeeds(first)) return
    val slow = if (first == SideId.PLAYER) {
        state.copy(player = state.player.with(active(first).unread()))
    } else {
        state.copy(rival = state.rival.with(active(first).unread()))
    }
    if (!slow.outspeeds(first)) learn(first)
}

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
    // The poison would do it good
    val feeds = foe.ability == POISON_HEAL && statusOf(move) in POISONS && move.effect.statChanges.isEmpty()
    return hurried || raises || feeds || takesIn(move, self, foe)
}

private val POISONS = setOf(Status.POISON, Status.BAD_POISON)

/** Those that are of no good to who has them, so nobody wants them nor takes them away from the foe */
internal val HINDERING = setOf(TRUANT, SLOW_START, "defeatist", KLUTZ, STALL)

/** Whether there is a reason for the rival to leave the foe without its ability, as far as it knows it */
internal val Combatant.worthSpoiling: Boolean
    get() = !shieldedAbility && ability in ABILITIES && ability !in WITHOUT_EFFECT && ability !in HINDERING && ability !in PERMANENT

/** As it would be once out: the abilities that hold it back have not gone off in who is still waiting */
internal fun Combatant.onceOut(): Combatant = if (ability == SLOW_START && slowTurns == 0) copy(slowTurns = SLOW_TURNS) else this

/** With the type its Protean would take from [move] */
internal fun Combatant.adapted(move: Move): Combatant =
    if (ability == PROTEAN && Volatile.RECOLOURED !in volatiles && move.type in TYPES) retyped(listOf(move.type)) else this

/** Whether the stats [move] takes from its user go up instead, and still can */
internal fun growsBy(move: Move, self: Combatant): Boolean =
    self.changed(1) < 0 && move.effect.category == "damage-raise" && move.total(1) < 0 &&
        move.effect.statChanges.any { change -> self.canChange(Stat.entries.first { it.id == change.stat }, change.change) }
