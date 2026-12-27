package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Revived
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.Serializable

internal const val PARTING_SHOT = "parting-shot"
internal const val CHILLY_RECEPTION = "chilly-reception"
internal const val REVIVAL_BLESSING = "revival-blessing"
internal const val LUNAR_DANCE = "lunar-dance"
internal const val WISH = "wish"

/** Their user goes back once they have hit */
internal val RETREATING = setOf("flip-turn", "u-turn", "volt-switch")

/** Another one of the target takes its place once they have hit */
internal val THROWING_OUT = setOf("circle-throw", "dragon-tail")

/** Who is to leave once its move is over; [chased] when a Pursuit gets to hit it on its way out */
internal data class Departure(val side: SideId, val chased: Boolean)

/** A Wish made in that [turn], and the HP it gives back */
@Serializable
data class MadeWish(val amount: Int, val turn: Int)

/** With nobody to take its place, it stays */
internal fun BattleTurn.leaveWith(side: SideId, chased: Boolean = true) {
    if (state.team(side).bench.isNotEmpty()) departing = Departure(side, chased)
}

/** The user of a move that has hit goes back, unless an Eject Button takes the other one out first */
internal fun BattleTurn.retreat(side: SideId) {
    if (!active(side).fainted && ejected != side.other) leaveWith(side)
}

/** It only leaves if it has moved some stat, which a Contrary raises */
internal fun BattleTurn.partingShot(side: SideId, target: SideId, lower: () -> Unit): Boolean {
    val told = events.size
    lower()
    val moved = events.drop(told).any { it is StatChanged && it.side == target && it.change != 0 }
    if (moved) leaveWith(side)
    return moved
}

/** The snow comes even if nobody can take its place, and the other way round */
internal fun BattleTurn.tellJoke(side: SideId): Boolean {
    message(MessageKey.JOKE, side)
    val snows = setWeather(Weather.SNOW, side)
    leaveWith(side)
    return snows || state.team(side).bench.isNotEmpty()
}

/** The members of [side] that somebody may choose now: the fainted ones for a Revival Blessing, or who may come out */
fun BattleState.choices(side: SideId): List<Int> =
    if (side in reviving) team(side).fallen else team(side).bench

private val Team.fallen: List<Int> get() = members.indices.filter { members[it].fainted }

/** Whoever plays [side] then chooses who it is for; the AI does it at once */
internal fun BattleTurn.bless(side: SideId): Boolean {
    if (state.team(side).fallen.isEmpty()) return false
    state = state.copy(reviving = state.reviving + side)
    when {
        state.rules.versus -> state = state.copy(phase = Phase.REPLACING, replacing = setOf(side))
        side == SideId.PLAYER -> state = state.copy(phase = Phase.REPLACING)
        else -> bringBack(side, BattleAi.revived(state))
    }
    return true
}

/** The member of [side] at [index] is back with half its HP, and stays in the bench */
internal fun BattleTurn.bringBack(side: SideId, index: Int) {
    val team = state.team(side)
    val member = team.members[index]
    val back = member.copy(
        hp = maxOf(member.stats.hp / 2, 1),
        status = null,
        statusTurns = 0,
        revivals = member.revivals + 1,
    )
    setTeam(side, team.copy(members = team.members.mapIndexed { at, it -> if (at == index) back else it }))
    state = state.copy(reviving = state.reviving - side)
    val after = state.team(side)
    val seen = after.seenIndex(index).takeIf { it != index }?.let { SeenPlace(it, after.seen().members[it].hp) }
    emit(Revived(side, index, back.hp, seen))
}

/** It is for whoever is out at the end of the next turn. Only one at once for each side */
internal fun BattleTurn.makeWish(side: SideId): Boolean {
    if (side in state.made) return false
    val wish = MadeWish(maxOf(active(side).stats.hp / 2, 1), state.turn)
    state = state.copy(made = state.made + (side to wish))
    return true
}

/** At the end of a turn, the Wish that [side] made in the one before comes true. With nobody standing it is lost */
internal fun BattleTurn.fulfilWish(side: SideId) {
    val wish = state.made[side]?.takeIf { it.turn < state.turn } ?: return
    state = state.copy(made = state.made - side)
    if (active(side).fainted || !active(side).hurt) return
    message(MessageKey.WISH_FULFILLED, side)
    heal(side, wish.amount)
}

private fun Combatant.needsMoon(): Boolean =
    hp < stats.hp || status != null || moves.any { it.pp < it.maxPp }

/** The next one that comes out in need of it has all its HP and PP back, and no status */
internal fun BattleTurn.grantMoon(side: SideId) {
    val target = active(side)
    if (side !in state.moonlit || target.fainted || !target.needsMoon()) return
    state = state.copy(moonlit = state.moonlit - side)
    message(MessageKey.MOON_GRANTED, side)
    heal(side, target.stats.hp)
    cure(side)
    update(side) { it.copy(moves = it.moves.map { move -> move.copy(pp = move.maxPp) }) }
}

/** Whether the types of [foe] have the upper hand against [self] */
internal fun outmatched(self: Combatant, foe: Combatant): Boolean =
    foe.types.any { effectiveness(it, self.types) > 1 }

/** Whether there is no use at all in the rival using [move] now, as nobody can come out, come back or be healed */
internal fun pointlessToLeave(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val alone = state.rival.bench.isEmpty()
    return when (move.id) {
        CHILLY_RECEPTION -> alone && (state.weather?.id == Weather.SNOW || state.weather?.id?.extreme == true)
        PARTING_SHOT -> foe.unshakeable(self) ||
            listOf(Stat.ATTACK, Stat.SPECIAL_ATTACK).all { foe.stage(it) <= -BattleConfig.MAX_STAGE }
        REVIVAL_BLESSING -> state.rival.fallen.isEmpty()
        LUNAR_DANCE -> state.rival.bench.none { state.rival.members[it].needsMoon() }
        WISH -> SideId.RIVAL in state.made || self.healBlock > 0
        else -> false
    }
}

/** Whether a rival that thinks finds [move], which is not [pointlessToLeave], worth a turn */
internal fun worthwhileToLeave(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val alone = state.rival.bench.isEmpty()
    return when (move.id) {
        CHILLY_RECEPTION, PARTING_SHOT -> !alone && (outmatched(self, foe) || self.stages.values.sum() < 0)
        REVIVAL_BLESSING -> true
        WISH -> self.hp * 3 <= self.stats.hp * 2
        else -> false
    }
}

/** Whether hitting with [move] also gets the rival out of where it does badly */
internal fun getsAway(state: BattleState, move: Move): Boolean =
    move.id in RETREATING && state.rival.bench.isNotEmpty() && outmatched(state.rival.current, state.player.current) &&
        state.rival.bench.any { index ->
            !outmatched(state.rival.members[index], state.player.current)
        }

/** The attack of [move] the foe has last used, if it was one that touches */
internal fun hasTouched(foe: Combatant): Boolean = foe.lastUsed?.let { MoveFlags.makesContact(it) } == true &&
    foe.lastUsed.let { it == BattleConfig.STRUGGLE || Pokedex.move(it).damageClass != "status" }

private val LEAVING = RETREATING + setOf(BattleConfig.TELEPORT, PARTING_SHOT, CHILLY_RECEPTION, SHED_TAIL)

/** The move that makes the one that is out for [side] leave, while who takes its place is being chosen */
internal fun BattleState.leavingWith(side: SideId): String? = team(side).current.run {
    lastUsed?.takeIf { phase == Phase.REPLACING && !turnOver && !fainted && side !in reviving && it in LEAVING }
}
