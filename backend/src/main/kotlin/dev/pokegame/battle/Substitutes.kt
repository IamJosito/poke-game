package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.SubstituteChanged
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

internal const val SUBSTITUTE = "substitute"
internal const val SHED_TAIL = "shed-tail"

/** Parts of the maximum HP: those a Substitute has, which it costs too, and what a Shed Tail costs */
private const val SUBSTITUTE_PART = 4

@Serializable
enum class SubstitutePhase {
    @SerialName("start")
    START,

    /** It has taken a hit and still stands */
    @SerialName("hit")
    HIT,

    @SerialName("broken")
    BROKEN,
}

/** Who a move that is aimed at the Pokémon in front reaches */
private val AIMED = setOf("selected-pokemon", "all-opponents", "all-other-pokemon", "random-opponent")

/** Aimed at the Pokémon in front, and not at its side or at the field */
internal val Move.aimed: Boolean get() = target in AIMED && !isSideMove(this) && !isFieldMove(this)

/**
 * What a hit does to its own user, or to the field, also when a Substitute takes it. The rest is for
 * who is behind it, and so does nothing
 */
private val NOT_FOR_TARGET = BattleConfig.TRAP_REMOVERS + setOf(
    FINAL_GAMBIT, BURN_UP, RAGE, "pay-day", "baddy-bad", "glitzy-glow", "ceaseless-edge", "stone-axe", DOUBLE_SHOCK,
    "ice-spinner", STEEL_ROLLER, PLASMA_FISTS, "sparkly-swirl", "core-enforcer", GLAIVE_RUSH,
)

/** Whether [move] still does what it does besides its damage after hitting a Substitute */
internal fun worksOnSubstitute(move: Move): Boolean = move.id in NOT_FOR_TARGET

/** Whether the Substitute of [target] is what takes [move]: sounds and a few others, and an Infiltrator, go past it */
internal fun behindSubstitute(move: Move, user: Combatant, target: Combatant): Boolean =
    target.substitute > 0 && !MoveFlags.has(move.id, "bypasssub") && user.ability != "infiltrator"

/** The Substitute in front of the one that [side] uses [move] on is what takes it */
internal fun BattleTurn.covered(side: SideId, move: Move): Boolean =
    behindSubstitute(move, active(side), active(side.other))

/** The Substitute of [side] takes a hit of [amount], and returns what it has really lost */
internal fun BattleTurn.hitSubstitute(side: SideId, amount: Int): Int {
    val taken = amount.coerceIn(0, active(side).substitute)
    val left = active(side).substitute - taken
    update(side) { it.copy(substitute = left) }
    emit(SubstituteChanged(side, if (left > 0) SubstitutePhase.HIT else SubstitutePhase.BROKEN))
    // A balloon bursts all the same
    if (active(side).carries(AIR_BALLOON)) activateItem(side, spent = true)
    return taken
}

/** [side] gives up [cost] HP for a Substitute, which also gets it out of what traps it */
private fun BattleTurn.putSubstitute(side: SideId, cost: Int) {
    val max = active(side).stats.hp
    hurt(side, maxOf(cost, 1), DamageSource.SACRIFICE, direct = true)
    update(side) { it.copy(substitute = maxOf(max / SUBSTITUTE_PART, 1), trapTurns = 0, tightlyTrapped = false) }
    emit(SubstituteChanged(side, SubstitutePhase.START))
}

private val Combatant.canSubstitute: Boolean get() = substitute == 0 && hp > maxOf(stats.hp / SUBSTITUTE_PART, 1)

private val Combatant.tailCost: Int get() = (stats.hp + 1) / 2

internal fun BattleTurn.makeSubstitute(side: SideId): Boolean {
    if (!active(side).canSubstitute) return false
    putSubstitute(side, active(side).stats.hp / SUBSTITUTE_PART)
    return true
}

/** The Substitute is for whoever comes out in its place, whom nothing else reaches */
internal fun BattleTurn.shedTail(side: SideId): Boolean {
    val user = active(side)
    if (state.team(side).bench.isEmpty() || user.substitute > 0 || user.hp <= user.tailCost) return false
    putSubstitute(side, user.tailCost)
    state = state.copy(shedding = state.shedding + side)
    leaveWith(side, chased = false)
    return true
}

/** Whether there is no use at all in the rival using [move] now, for a Substitute there is or there cannot be */
internal fun pointlessBySubstitute(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    return when (move.id) {
        SUBSTITUTE -> !self.canSubstitute
        SHED_TAIL -> state.rival.bench.isEmpty() || self.substitute > 0 || self.hp <= self.tailCost
        // What hits the Substitute is the move they turn into
        MIRROR_MOVE, NATURE_POWER -> false
        else -> move.damageClass == "status" && move.aimed && !targetsSelf(move, self) &&
            behindSubstitute(move, self, state.player.current)
    }
}

/** Whether a rival that thinks finds a Substitute worth its HP */
internal fun worthwhileSubstitute(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val healthy = self.hp * 4 > self.stats.hp * 3
    if (move.id == SHED_TAIL) return healthy && outmatched(self, foe)
    // What the foe does with its turns is lost on it, or the foe loses HP meanwhile
    val harmless = foe.moves.count { Pokedex.move(it.id).run { damageClass == "status" && aimed } } >= 2
    return healthy && (harmless || foe.wearsOut || foe.status == Status.SLEEP)
}

/** Whether it loses HP by itself at the end of each turn */
internal val Combatant.wearsOut: Boolean
    get() = trapTurns > 0 || seeded || cursed || salted || status == Status.BURN ||
        (ability != POISON_HEAL && (status == Status.POISON || status == Status.BAD_POISON))
