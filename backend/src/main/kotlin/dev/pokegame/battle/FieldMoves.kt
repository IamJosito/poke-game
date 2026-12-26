package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.BarrierChanged
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val DEFOG = "defog"
internal const val COURT_CHANGE = "court-change"
internal const val ION_DELUGE = "ion-deluge"
internal const val HAPPY_HOUR = "happy-hour"
internal const val CELEBRATE = "celebrate"
private const val AURORA_VEIL = "aurora-veil"
private const val STICKY_WEB = "sticky-web"
private const val TRICK_ROOM = "trick-room"
private const val FAIRY_LOCK = "fairy-lock"
private const val MUD_SPORT = "mud-sport"
private const val WATER_SPORT = "water-sport"
private const val LUCKY_CHANT = "lucky-chant"
private const val HAIL = "hail"

/** They reach everything at once, or do nothing to who is in front */
internal val WHOLE_FIELD_MOVES = setOf(COURT_CHANGE, ION_DELUGE, HAPPY_HOUR, CELEBRATE)

/** Neither of the two needs a reason to be used, and nothing of the battle changes with them */
private val FOR_FUN = setOf(HAPPY_HOUR, CELEBRATE)

/** Those that bring something to the field and say in this file when the rival uses them */
internal val NEW_FIELD_MOVES = setOf(
    AURORA_VEIL, COURT_CHANGE, DEFOG, FAIRY_LOCK, HAIL, ION_DELUGE, LUCKY_CHANT, "misty-terrain", MUD_SPORT, "psychic-terrain",
    STICKY_WEB, TRICK_ROOM, WATER_SPORT,
)

/** What Defog blows away from the side of its target */
private val BLOWN_AWAY = listOf(Barrier.REFLECT, Barrier.LIGHT_SCREEN, Barrier.AURORA_VEIL, Barrier.SAFEGUARD, Barrier.MIST)

/** The weathers in which an Aurora Veil can be raised */
internal val Weather?.frosty: Boolean get() = this == Weather.SNOW || this == Weather.HAIL

/** Whether the slower one goes first among the moves of the same priority */
internal val BattleState.reversed: Boolean get() = Room.TRICK_ROOM in rooms

/** Whether [side] would go before the other one with moves of the same priority; neither does when they are as fast */
internal fun BattleState.outspeeds(side: SideId): Boolean = if (reversed) {
    speedOf(side) < speedOf(side.other)
} else {
    speedOf(side) > speedOf(side.other)
}

/** Whether the rival would use [move] before the foe does anything, unless it hurries too */
internal fun BattleState.getsAhead(move: Move): Boolean = move.priority > 0 || outspeeds(SideId.RIVAL)

/** False when it does nothing */
internal fun BattleTurn.useOnWholeField(side: SideId, move: Move): Boolean = when (move.id) {
    COURT_CHANGE -> changeCourts(side)
    ION_DELUGE -> !state.ionized && true.also { ionize(side) }
    HAPPY_HOUR -> {
        // Only the player is paid, and just twice however many times it is used
        if (side == SideId.PLAYER && !state.rules.versus) state = state.copy(happyHour = true)
        message(MessageKey.HAPPY_HOUR, side)
        true
    }
    else -> {
        message(MessageKey.CELEBRATED, side)
        true
    }
}

/** Until the turn ends, the Normal moves are Electric */
internal fun BattleTurn.ionize(side: SideId) {
    state = state.copy(ionized = true)
    message(MessageKey.ION_DELUGE, side)
}

/** What is on each side goes to the other one, with the turns and the layers it has left */
private fun BattleTurn.changeCourts(side: SideId): Boolean {
    if (!state.littered) return false
    state = state.copy(sides = SideId.entries.associateWith { state.side(it.other) })
    message(MessageKey.COURTS_CHANGED, side)
    return true
}

private val BattleState.littered: Boolean
    get() = SideId.entries.any { side(it).run { barriers.isNotEmpty() || hazards.isNotEmpty() } }

/** Its evasion is safe behind a Substitute, but nothing else is. False when there was nothing to blow away */
internal fun BattleTurn.defog(side: SideId): Boolean {
    val target = side.other
    val told = events.size
    if (active(target).substitute == 0 || active(side).ability == "infiltrator") {
        boost(target, listOf(Stat.EVASION to -1), side)
    }
    for (barrier in BLOWN_AWAY.filter { it in state.side(target).barriers }) {
        takeDown(target, barrier)
        emit(BarrierChanged(target, barrier, BarrierPhase.BROKEN))
    }
    listOf(target, side).forEach { sweepHazards(it, HazardPhase.BLOWN) }
    clearTerrain()
    val happened = events.drop(told)
    if (happened.isEmpty()) message(MessageKey.FAILED, side)
    return happened.any { it !is StatChanged || it.change != 0 }
}

/** Trick Room gives their Room Service to those that are out, or to who comes out later */
internal fun BattleTurn.enterRoom(side: SideId) {
    if (state.reversed) serveRoom(side)
}

private fun Combatant.knows(which: (Move) -> Boolean): Boolean = moves.any { which(Pokedex.move(it.id)) }

private fun Combatant.attacksWith(type: String): Boolean = knows { it.damageClass != "status" && it.type == type }

/** Whether the rival gains more than it loses by swapping the sides */
private fun BattleState.gainByChanging(): Int {
    fun worth(side: SideId) = side(side).run { barriers.size - hazards.values.sum() }
    return worth(SideId.PLAYER) - worth(SideId.RIVAL)
}

/** Whether there is no use at all in the rival using [move], one of this file, now */
internal fun pointlessOnField(state: BattleState, move: Move): Boolean {
    val foe = state.player.current
    val theirs = state.side(SideId.PLAYER)
    return when (move.id) {
        in FOR_FUN -> true
        AURORA_VEIL -> !state.conditions().weather.frosty
        COURT_CHANGE -> state.gainByChanging() <= 0
        DEFOG -> foe.stage(Stat.EVASION) <= 0 && BLOWN_AWAY.none { it in theirs.barriers } &&
            state.side(SideId.RIVAL).hazards.isEmpty() && state.terrain == null
        ION_DELUGE -> state.ionized || !foe.attacksWith("normal")
        HAIL -> state.weather?.id.let { it == Weather.HAIL || it?.extreme == true }
        "misty-terrain" -> state.terrain?.id == Terrain.MISTY
        "psychic-terrain" -> state.terrain?.id == Terrain.PSYCHIC
        FAIRY_LOCK -> "ghost" in foe.types || foe.carries(SHED_SHELL) || (state.player.bench.isEmpty() && !state.rules.canFlee)
        // It would leave things as they were for who is glad of them
        TRICK_ROOM -> state.outspeeds(SideId.RIVAL)
        else -> false
    }
}

/** Whether a rival that thinks finds [move], which is not [pointlessOnField], worth a turn; null for those of other files */
internal fun worthwhileOnField(state: BattleState, move: Move): Boolean? {
    if (move.id !in NEW_FIELD_MOVES && move.id !in FOR_FUN) return null
    val self = state.rival.current
    val foe = state.player.current
    val own = state.side(SideId.RIVAL)
    return when (move.id) {
        // It adds nothing to the other two screens
        AURORA_VEIL -> !(Barrier.REFLECT in own.barriers && Barrier.LIGHT_SCREEN in own.barriers)
        COURT_CHANGE -> true
        DEFOG -> own.hazards.values.sum() > state.side(SideId.PLAYER).hazards.values.sum() ||
            BLOWN_AWAY.any { it in state.side(SideId.PLAYER).barriers }
        FAIRY_LOCK -> foe.wearsOut || foe.perish > 0
        HAIL -> state.thrivesInHail(self) && !state.thrivesInHail(foe)
        ION_DELUGE -> effectiveness("electric", self.types) == 0.0 || self.ability in setOf("volt-absorb", "lightning-rod", "motor-drive")
        LUCKY_CHANT -> foe.focused || (foe.rules?.critRate ?: 0) > 0 || foe.laserTurns > 0 || foe.knows { it.effect.critRate > 0 }
        "misty-terrain" -> (self.grounded && self.status == null && foe.knows { it.damageClass == "status" && it.effect.ailment != null }) ||
            (self.grounded && foe.attacksWith("dragon"))
        "psychic-terrain" -> (self.grounded && self.attacksWith("psychic")) || (self.grounded && foe.knows { it.usedBy(foe, self, state.conditions()).priority > 0 && it.aimed })
        MUD_SPORT -> foe.attacksWith("electric") && effectiveness("electric", self.types) > 1
        WATER_SPORT -> foe.attacksWith("fire") && effectiveness("fire", self.types) > 1
        STICKY_WEB -> !state.reversed && state.player.bench.any { state.player.members[it].grounded }
        // Slower than the one in front, it is the first one from then on
        TRICK_ROOM -> state.speedOf(SideId.RIVAL) < state.speedOf(SideId.PLAYER)
        else -> false
    }
}

/** Whether hail does nothing bad to [who], or something good */
private fun BattleState.thrivesInHail(who: Combatant): Boolean = who.hailproof || who.ability == "magic-guard" ||
    who.knows { it.id == "blizzard" || it.id == AURORA_VEIL }

/** Whether the hail takes nothing from it, its Magic Guard aside */
internal val Combatant.hailproof: Boolean
    get() = "ice" in types || ability in setOf("ice-body", "snow-cloak", "overcoat") || goggled
