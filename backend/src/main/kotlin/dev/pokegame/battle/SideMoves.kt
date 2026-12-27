package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.BarrierChanged
import dev.pokegame.battle.BattleEvent.HazardChanged
import dev.pokegame.battle.BattleEvent.RoomChanged
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

private const val STEALTH_ROCK_PART = 8

/** Part of the maximum HP, out of 24, that each layer of Spikes takes */
private val SPIKES_DAMAGE = listOf(0, 3, 4, 6)

/** Protecting itself again and again never gets harder than this many times in a row */
private const val MAX_GUARD_STREAK = 6

/**
 * What guards one side, whoever is out, for [turns] counting the one it is set in. A [screen] softens
 * hits, and so Light Clay makes it last longer
 */
@Serializable
enum class Barrier(val turns: Int = 5, val screen: Boolean = false) {
    @SerialName("reflect")
    REFLECT(screen = true),

    @SerialName("light-screen")
    LIGHT_SCREEN(screen = true),

    @SerialName("safeguard")
    SAFEGUARD,

    @SerialName("mist")
    MIST,

    @SerialName("tailwind")
    TAILWIND(4),

    /** As good as the other two, but with only one of them at once */
    @SerialName("aurora-veil")
    AURORA_VEIL(screen = true),

    /** No hit is critical */
    @SerialName("lucky-chant")
    LUCKY_CHANT,
}

/** What waits on one side for those that come out, with up to [layers] */
@Serializable
enum class Hazard(val layers: Int) {
    @SerialName("spikes")
    SPIKES(3),

    @SerialName("toxic-spikes")
    TOXIC_SPIKES(2),

    @SerialName("stealth-rock")
    STEALTH_ROCK(1),

    @SerialName("sticky-web")
    STICKY_WEB(1),
}

/** What changes the rules for both sides, for [turns] counting the one it is set in */
@Serializable
enum class Room(val turns: Int = 5) {
    @SerialName("gravity")
    GRAVITY,

    @SerialName("wonder-room")
    WONDER_ROOM,

    /** What anybody holds does nothing */
    @SerialName("magic-room")
    MAGIC_ROOM,

    /** The slower ones go first */
    @SerialName("trick-room")
    TRICK_ROOM,

    /** The Electric moves, or those of Fire, are weaker */
    @SerialName("mud-sport")
    MUD_SPORT,

    @SerialName("water-sport")
    WATER_SPORT,

    /** Nobody leaves in the turn after the one it is set in */
    @SerialName("fairy-lock")
    FAIRY_LOCK(2),
    ;

    /** Used again, it goes away instead of failing */
    val closes: Boolean get() = this == WONDER_ROOM || this == MAGIC_ROOM || this == TRICK_ROOM
}

/**
 * What is on one side of the field: the turns left of its barriers and the layers of its hazards.
 * [extended] are the barriers that last longer because of an item the other person has not seen, by who
 * raised them, as in [WeatherState]
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class SideState(
    val barriers: Map<Barrier, Int> = emptyMap(),
    val hazards: Map<Hazard, Int> = emptyMap(),
    @EncodeDefault(EncodeDefault.Mode.NEVER) val extended: Map<Barrier, SideId> = emptyMap(),
) {
    /** The turns left of each barrier as the player is told of them */
    fun barriersSeen(): Map<Barrier, Int> = barriers.mapValues { (barrier, left) -> turnsSeen(left, extended[barrier]) }

    /** The same side for the other person */
    internal fun mirrored(): SideState = copy(extended = extended.mapValues { it.value.other })
}

@Serializable
enum class BarrierPhase {
    @SerialName("start")
    START,

    /** It has just softened a hit or kept something off */
    @SerialName("hold")
    HOLD,

    @SerialName("end")
    END,

    /** Taken down by a move */
    @SerialName("broken")
    BROKEN,
}

@Serializable
enum class HazardPhase {
    /** Set, or one layer more */
    @SerialName("start")
    START,

    /** A Poison type takes in the Toxic Spikes as it comes out */
    @SerialName("absorbed")
    ABSORBED,

    /** Blown away */
    @SerialName("end")
    END,

    /** A Defog of anybody has blown it away */
    @SerialName("blown")
    BLOWN,

    /** Somebody has just stepped on it, and what it does comes next */
    @SerialName("stepped")
    STEPPED,
}

/**
 * What a Pokémon, or its side, does to get through a turn; [falters] when repeating it may fail, and it
 * [counts] for that when anything else is used next
 */
internal enum class Guard(
    val falters: Boolean,
    val up: MessageKey,
    val held: MessageKey,
    val counts: Boolean = true,
) {
    PROTECT(true, MessageKey.SHIELD_UP, MessageKey.SHIELDED),
    ENDURE(true, MessageKey.BRACED, MessageKey.ENDURED),
    QUICK(false, MessageKey.QUICK_GUARD_UP, MessageKey.QUICK_GUARD_HELD),
    WIDE(false, MessageKey.WIDE_GUARD_UP, MessageKey.WIDE_GUARD_HELD),

    /** As good as [PROTECT], but they make who touches it pay. But for the first two, they let status moves through */
    BUNKER(true, MessageKey.SHIELD_UP, MessageKey.SHIELDED),
    SPIKY_SHIELD(true, MessageKey.SHIELD_UP, MessageKey.SHIELDED),
    BULWARK(true, MessageKey.SHIELD_UP, MessageKey.SHIELDED),
    KINGS_SHIELD(true, MessageKey.SHIELD_UP, MessageKey.SHIELDED),
    OBSTRUCT(true, MessageKey.SHIELD_UP, MessageKey.SHIELDED),
    SILK_TRAP(true, MessageKey.SHIELD_UP, MessageKey.SHIELDED),

    /** Only from status moves, and only from the rest */
    CRAFTY(false, MessageKey.CRAFTY_SHIELD_UP, MessageKey.CRAFTY_SHIELD_HELD, counts = false),
    MAT(false, MessageKey.MAT_BLOCK_UP, MessageKey.MAT_BLOCK_HELD, counts = false),
    ;

    /** Only of who used it, so it leaves with them */
    val personal: Boolean get() = falters
}

internal val BARRIER_MOVES = mapOf(
    "reflect" to Barrier.REFLECT,
    "light-screen" to Barrier.LIGHT_SCREEN,
    "safeguard" to Barrier.SAFEGUARD,
    "mist" to Barrier.MIST,
    "tailwind" to Barrier.TAILWIND,
    "aurora-veil" to Barrier.AURORA_VEIL,
    "lucky-chant" to Barrier.LUCKY_CHANT,
)
internal val HAZARD_MOVES = mapOf(
    "spikes" to Hazard.SPIKES,
    "toxic-spikes" to Hazard.TOXIC_SPIKES,
    "stealth-rock" to Hazard.STEALTH_ROCK,
    "sticky-web" to Hazard.STICKY_WEB,
)
internal val ROOM_MOVES = mapOf(
    "gravity" to Room.GRAVITY,
    "wonder-room" to Room.WONDER_ROOM,
    "magic-room" to Room.MAGIC_ROOM,
    "trick-room" to Room.TRICK_ROOM,
    "mud-sport" to Room.MUD_SPORT,
    "water-sport" to Room.WATER_SPORT,
    "fairy-lock" to Room.FAIRY_LOCK,
)
internal val GUARD_MOVES = mapOf(
    "protect" to Guard.PROTECT,
    "detect" to Guard.PROTECT,
    "endure" to Guard.ENDURE,
    "quick-guard" to Guard.QUICK,
    "wide-guard" to Guard.WIDE,
    "baneful-bunker" to Guard.BUNKER,
    "spiky-shield" to Guard.SPIKY_SHIELD,
    "burning-bulwark" to Guard.BULWARK,
    "kings-shield" to Guard.KINGS_SHIELD,
    "obstruct" to Guard.OBSTRUCT,
    "silk-trap" to Guard.SILK_TRAP,
    "crafty-shield" to Guard.CRAFTY,
    MAT_BLOCK to Guard.MAT,
)

internal const val MAT_BLOCK = "mat-block"

/** Those that hurt or weaken who touches their user */
private val PUNISHING =
    setOf(Guard.BUNKER, Guard.SPIKY_SHIELD, Guard.BULWARK, Guard.KINGS_SHIELD, Guard.OBSTRUCT, Guard.SILK_TRAP)

/** Part of its maximum HP a Spiky Shield takes from who touches it */
private const val THORNS_PART = 8

/** They reach a whole field or their own user, never the Pokémon in front */
internal fun isSideMove(move: Move): Boolean = move.id == BattleConfig.HAZE || move.id == BattleConfig.BATON_PASS ||
    move.id in BARRIER_MOVES || move.id in HAZARD_MOVES || move.id in ROOM_MOVES || move.id in GUARD_MOVES ||
    move.id in WHOLE_FIELD_MOVES

/** Moves that would hit several Pokémon, which Wide Guard stops also one on one */
internal val Move.spread: Boolean get() = target == "all-opponents" || target == "all-other-pokemon"

fun BattleState.side(side: SideId): SideState = sides[side] ?: SideState()

internal fun BattleTurn.setSide(side: SideId, change: (SideState) -> SideState) {
    state = state.copy(sides = state.sides + (side to change(state.side(side))))
}

/** False when it does nothing */
internal fun BattleTurn.useSideMove(side: SideId, move: Move): Boolean {
    if (move.id in WHOLE_FIELD_MOVES) return useOnWholeField(side, move)
    BARRIER_MOVES[move.id]?.let { return raise(side, it) }
    HAZARD_MOVES[move.id]?.let { return lay(side.other, it) }
    ROOM_MOVES[move.id]?.let { return open(it) }
    GUARD_MOVES[move.id]?.let { return guard(side, it) }
    return if (move.id == BattleConfig.HAZE) clearStats() else passBaton(side)
}

internal fun BattleTurn.raise(side: SideId, barrier: Barrier): Boolean {
    if (barrier in state.side(side).barriers) return false
    if (barrier == Barrier.AURORA_VEIL && !conditions.weather.frosty) return false
    val turns = barrierTurns(side, barrier)
    val hidden = barrier.screen && extendsUnseen(side, turns)
    setSide(side) {
        it.copy(
            barriers = it.barriers + (barrier to turns),
            extended = if (hidden) it.extended + (barrier to side) else it.extended,
        )
    }
    emit(BarrierChanged(side, barrier, BarrierPhase.START))
    if (barrier == Barrier.TAILWIND && active(side).ability == WIND_RIDER) trigger(side, Stat.ATTACK, 1)
    return true
}

/** Whoever takes it away, or its turns, tells it */
internal fun BattleTurn.takeDown(side: SideId, barrier: Barrier) =
    setSide(side) { it.copy(barriers = it.barriers - barrier, extended = it.extended - barrier) }

internal fun BattleTurn.lay(side: SideId, hazard: Hazard): Boolean {
    val layers = (state.side(side).hazards[hazard] ?: 0) + 1
    if (layers > hazard.layers) return false
    setSide(side) { it.copy(hazards = it.hazards + (hazard to layers)) }
    emit(HazardChanged(side, hazard, HazardPhase.START, layers))
    return true
}

/** Wonder Room, Magic Room and Trick Room used again close it, while the rest fail */
private fun BattleTurn.open(room: Room): Boolean {
    if (room in state.rooms) {
        if (room.closes) close(room)
        return room.closes
    }
    state = state.copy(rooms = state.rooms + (room to room.turns))
    emit(RoomChanged(room, FieldPhase.START))
    if (room == Room.GRAVITY) {
        val fallen = SideId.entries.filter { active(it).floating || active(it).flyingUp }
        SideId.entries.forEach(::bringDown)
        SideId.entries.forEach(::weighDown)
        fallen.forEach { message(MessageKey.GROUNDED, it) }
    }
    if (room == Room.MAGIC_ROOM) SideId.entries.forEach(::enchant)
    if (room == Room.TRICK_ROOM) bySpeed().forEach(::enterRoom)
    return true
}

private fun BattleTurn.close(room: Room) {
    state = state.copy(rooms = state.rooms - room)
    if (room == Room.GRAVITY) {
        SideId.entries.forEach { side -> update(side) { it.copy(volatiles = it.volatiles - Volatile.HEAVY) } }
    }
    if (room == Room.MAGIC_ROOM) {
        SideId.entries.forEach { side -> update(side) { it.copy(volatiles = it.volatiles - Volatile.SPELLBOUND) } }
    }
    emit(RoomChanged(room, FieldPhase.END))
}

/** Gravity also reaches those that come out later */
internal fun BattleTurn.weighDown(side: SideId) {
    if (Room.GRAVITY in state.rooms) update(side) { it.copy(volatiles = it.volatiles + Volatile.HEAVY, levitating = 0, lifted = 0) }
}

/** So does Magic Room */
internal fun BattleTurn.enchant(side: SideId) {
    if (Room.MAGIC_ROOM in state.rooms) update(side) { it.copy(volatiles = it.volatiles + Volatile.SPELLBOUND) }
}

internal fun BattleTurn.clearStats(): Boolean {
    SideId.entries.forEach { side -> update(side) { it.copy(stages = emptyMap()) } }
    message(MessageKey.ALL_STATS_CLEARED, SideId.PLAYER)
    return true
}

/** It needs somebody left to act, and each time in a row it is three times less likely to work */
private fun BattleTurn.guard(side: SideId, guard: Guard): Boolean {
    val other = side.other
    if (other in done || other in dragged || active(other).fainted) return false
    val streak = guardStreaks[side] ?: 0
    var odds = 1
    repeat(streak) { odds *= 3 }
    if (guard.falters && streak > 0 && random.nextInt(odds) != 0) return false
    guards[side] = guard
    if (guard.counts) update(side) { it.copy(guardStreak = minOf(streak + 1, MAX_GUARD_STREAK)) }
    message(guard.up, side)
    return true
}

/** What [target] does this turn to stop [move], if it does stop it */
internal fun BattleTurn.guardAgainst(target: SideId, move: Move): Guard? {
    val guard = guards[target] ?: return null
    val status = move.damageClass == "status"
    // Nothing of that kind goes past it
    if (guard == Guard.CRAFTY) return guard.takeIf { status }
    if (move.id in BattleConfig.UNPROTECTED) return null
    return guard.takeIf {
        when (it) {
            Guard.PROTECT, Guard.BUNKER, Guard.SPIKY_SHIELD -> true
            Guard.BULWARK, Guard.KINGS_SHIELD, Guard.OBSTRUCT, Guard.SILK_TRAP, Guard.MAT -> !status
            Guard.QUICK -> move.priority > 0
            Guard.WIDE -> move.spread
            Guard.ENDURE, Guard.CRAFTY -> false
        }
    }
}

/** What the [guard] of the other side does to [attacker], whose [move] it has just stopped, if it has touched it */
internal fun BattleTurn.punish(guard: Guard, attacker: SideId, move: String) {
    if (guard !in PUNISHING || !touches(active(attacker), move)) return
    val from = attacker.other
    when (guard) {
        Guard.BUNKER -> inflict(attacker, Status.POISON, from)
        Guard.BULWARK -> inflict(attacker, Status.BURN, from)
        Guard.KINGS_SHIELD -> boost(attacker, listOf(Stat.ATTACK to -1), from)
        Guard.OBSTRUCT -> boost(attacker, listOf(Stat.DEFENSE to -2), from)
        Guard.SILK_TRAP -> boost(attacker, listOf(Stat.SPEED to -1), from)
        else -> hurt(attacker, maxOf(active(attacker).stats.hp / THORNS_PART, 1), DamageSource.SPIKY_SHIELD)
    }
}

/** Feint, and the moves that come from hyperspace, lift what protects their target */
internal fun BattleTurn.liftGuard(target: SideId, told: MessageKey = MessageKey.FELL_FOR_FEINT) {
    if ((guards[target] ?: Guard.ENDURE) == Guard.ENDURE) return
    guards -= target
    message(told, target)
}

/** Endure leaves at least 1 HP, however many hits there are */
internal fun BattleTurn.braced(side: SideId, amount: Int): Int {
    val hp = active(side).hp
    if (guards[side] != Guard.ENDURE || amount < hp) return amount
    if (braced.add(side)) message(MessageKey.ENDURED, side)
    return hp - 1
}

/**
 * Whoever plays [side] then chooses who comes out, and what is left of the turn waits for them;
 * the AI does it at once.
 */
private fun BattleTurn.passBaton(side: SideId): Boolean {
    if (state.team(side).bench.isEmpty()) return false
    state = state.copy(passing = state.passing + side)
    when {
        state.rules.versus -> state = state.copy(phase = Phase.REPLACING, replacing = setOf(side))
        side == SideId.PLAYER -> state = state.copy(phase = Phase.REPLACING)
        else -> switchTo(side, BattleAi.replacement(state))
    }
    return true
}

/** Of what is marked on who uses Baton Pass, what the next one gets */
private val HANDED_OVER = setOf(Volatile.CHARGED, Volatile.TARRED, Volatile.TRICKED, Volatile.OCTOLOCKED)

/** What Baton Pass leaves of [passer] on this one */
internal fun Combatant.receiving(passer: Combatant): Combatant = copy(
    stages = passer.stages,
    confusion = passer.confusion,
    trapTurns = passer.trapTurns,
    tightlyTrapped = passer.tightlyTrapped,
    volatiles = volatiles + passer.volatiles.filter { it in HANDED_OVER },
    tauntTurns = passer.tauntTurns,
    seeded = passer.seeded,
    cursed = passer.cursed,
    perish = passer.perish,
    abilityGone = passer.abilityGone && !shieldedAbility,
    aquaRing = passer.aquaRing,
    rooted = passer.rooted,
    levitating = passer.levitating,
    focused = passer.focused,
    laserTurns = passer.laserTurns,
    embargo = passer.embargo,
    silenced = passer.silenced,
    healBlock = passer.healBlock,
    substitute = passer.substitute,
    lifted = passer.lifted,
).let { if (Volatile.TRICKED in it.volatiles) it.altered(StatBlock::tricked) else it }

/** Roar and Whirlwind: another one of the target comes out or, against a wild Pokémon, the battle ends */
internal fun BattleTurn.driveOut(side: SideId): Boolean {
    val target = side.other
    if (state.rules.opponent == OpponentKind.WILD) {
        if (active(side).pokemon.level < active(target).pokemon.level) return false
        message(MessageKey.DRIVEN_AWAY, target)
        finish(Outcome.FLED)
        return true
    }
    if (state.team(target).bench.isEmpty()) return false
    dragOut(target)
    return true
}

/** The barrier of [target] that softens a hit of [attacker]; a critical one or Infiltrator go through */
internal fun BattleState.barrierAgainst(attacker: SideId, physical: Boolean, critical: Boolean = false): Barrier? {
    if (critical || team(attacker).current.ability == "infiltrator") return null
    val screens = listOf(if (physical) Barrier.REFLECT else Barrier.LIGHT_SCREEN, Barrier.AURORA_VEIL)
    return screens.firstOrNull { it in side(attacker.other).barriers }
}

/** Whether [barrier] keeps off [side] what comes from [from] */
internal fun BattleTurn.shelters(barrier: Barrier, side: SideId, from: SideId): Boolean =
    from != side && barrier in state.side(side).barriers && active(from).ability != "infiltrator"

internal fun BattleTurn.holds(barrier: Barrier, side: SideId) = emit(BarrierChanged(side, barrier, BarrierPhase.HOLD))

/** Brick Break takes down the screens before it hits */
internal fun BattleTurn.breakScreens(side: SideId) {
    for (barrier in listOf(Barrier.REFLECT, Barrier.LIGHT_SCREEN, Barrier.AURORA_VEIL)) {
        if (barrier !in state.side(side).barriers) continue
        takeDown(side, barrier)
        emit(BarrierChanged(side, barrier, BarrierPhase.BROKEN))
    }
}

private fun BattleTurn.removeHazard(side: SideId, hazard: Hazard, phase: HazardPhase) {
    setSide(side) { it.copy(hazards = it.hazards - hazard) }
    emit(HazardChanged(side, hazard, phase))
}

internal fun BattleTurn.sweepHazards(side: SideId, phase: HazardPhase = HazardPhase.END) =
    state.side(side).hazards.keys.forEach { removeHazard(side, it, phase) }

/** What the active Pokémon of [side], which has just come out, finds on its side */
internal fun BattleTurn.stepOnHazards(side: SideId) {
    for ((hazard, layers) in state.side(side).hazards) {
        val target = active(side)
        if (target.fainted) return
        val max = target.stats.hp
        // A Poison type still takes the Toxic Spikes away
        val booted = target.carries(HEAVY_DUTY_BOOTS)
        when (hazard) {
            Hazard.STEALTH_ROCK -> if (!booted) {
                val amount = max * effectiveness("rock", target.types) / STEALTH_ROCK_PART
                hurt(side, maxOf(amount.toInt(), 1), DamageSource.STEALTH_ROCK)
            }
            Hazard.SPIKES -> if (target.grounded && !booted) {
                hurt(side, maxOf(max * SPIKES_DAMAGE[layers] / 24, 1), DamageSource.SPIKES)
            }
            Hazard.TOXIC_SPIKES -> if (target.grounded) stepOnToxicSpikes(side, layers)
            Hazard.STICKY_WEB -> if (target.grounded && !booted) {
                emit(HazardChanged(side, hazard, HazardPhase.STEPPED, layers))
                boost(side, listOf(Stat.SPEED to -1), side.other, laid = true)
            }
        }
    }
}

private fun BattleTurn.stepOnToxicSpikes(side: SideId, layers: Int) {
    if ("poison" in active(side).types) {
        removeHazard(side, Hazard.TOXIC_SPIKES, HazardPhase.ABSORBED)
        return
    }
    if (active(side).carries(HEAVY_DUTY_BOOTS)) return
    // Infiltrator is only for moves
    if (Barrier.SAFEGUARD in state.side(side).barriers) return
    // Nobody in front does it, so Synchronize has nobody to give it back to
    val status = if (layers > 1) Status.BAD_POISON else Status.POISON
    inflict(side, status, from = side, hazard = Hazard.TOXIC_SPIKES)
}

/** At the end of a turn, the barriers and then the rooms get closer to going away */
internal fun BattleTurn.countSides() {
    for (side in SideId.entries) {
        for ((barrier, turns) in state.side(side).barriers) {
            val left = turns - 1
            if (left > 0) {
                setSide(side) { it.copy(barriers = it.barriers + (barrier to left)) }
            } else {
                takeDown(side, barrier)
                emit(BarrierChanged(side, barrier, BarrierPhase.END))
            }
        }
    }
    for ((room, turns) in state.rooms) {
        if (turns > 1) state = state.copy(rooms = state.rooms + (room to turns - 1)) else close(room)
    }
}

/** Whether Gravity keeps this one from using [move] */
internal fun Combatant.tooHeavyFor(move: String): Boolean =
    Volatile.HEAVY in volatiles && move in BattleConfig.AIRBORNE

/** Whether there is no use at all in the rival using [move] now */
internal fun pointless(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    if (pointlessNow(state, move) || pointlessBySubstitute(state, move) || pointlessToReach(state, move) ||
        pointlessToTake(state, move) || pointlessToLeave(state, move) || pointlessByAbility(state, move)
    ) {
        return true
    }
    if (pointlessOnField(state, move)) return true
    if (move.id in FOE_EFFECT_MOVES) return pointlessOnFoe(state, move)
    if (pointlessToAlter(state, move) || pointlessToCure(state, move) || pointlessOnNature(state, move) ||
        pointlessToHaunt(state, move)
    ) {
        return true
    }
    if (pointlessForItself(state, move) || pointlessToCopy(state, move) || pointlessWithItems(state, move)) return true
    BARRIER_MOVES[move.id]?.let { return it in state.side(SideId.RIVAL).barriers }
    HAZARD_MOVES[move.id]?.let {
        return state.player.bench.isEmpty() || state.side(SideId.PLAYER).hazards[it] == it.layers
    }
    ROOM_MOVES[move.id]?.let { return it in state.rooms }
    GUARD_MOVES[move.id]?.let { guard ->
        val foes = foe.moves.map { Pokedex.move(it.id).usedBy(foe, self, state.conditions()) }
        return self.guardStreak > 0 ||
            (guard == Guard.QUICK && foes.none { it.priority > 0 }) || (guard == Guard.WIDE && foes.none { it.spread }) ||
            (guard == Guard.CRAFTY && foes.none { it.damageClass == "status" && it.aimed })
    }
    return when (move.id) {
        BattleConfig.HAZE -> foe.stages.values.sum() <= 0 && self.stages.values.sum() >= 0
        BattleConfig.BATON_PASS -> state.rival.bench.isEmpty()
        // It would only end the battle of a wild one
        in BattleConfig.DRIVING_OUT -> state.rules.opponent == OpponentKind.WILD || state.player.bench.isEmpty() ||
            foe.rulesAgainst(self)?.anchored == true
        else -> false
    }
}

/** Whether a rival that thinks finds [move], which is not [pointless], worth a turn */
internal fun worthwhile(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    worthwhileOnField(state, move)?.let { return it }
    if (move.id in FOE_EFFECT_MOVES) return worthwhileOnFoe(state, move)
    if (move.id in SELF_MOVES) return worthwhileForItself(state, move)
    if (move.id in STAT_MOVES || move.id in GARDENING) return worthwhileToAlter(state, move)
    if (move.id in CURING_MOVES) return worthwhileToCure(state, move)
    if (move.id in NATURE_MOVES) return worthwhileOnNature(state, move)
    if (move.id in HAUNTING_MOVES) return worthwhileToHaunt(state, move)
    if (move.id == PARTING_SHOT || move.id == CHILLY_RECEPTION) return worthwhileToLeave(state, move)
    if (move.id in COPY_MOVES || move.id in CALLING_MOVES) return worthwhileToCopy(state, move)
    if (move.id in ITEM_MOVES || move.id == MAGIC_ROOM || move.id == TEATIME) return worthwhileWithItems(state, move)
    fun Combatant.hitsPhysically() = stats.attack * (if (ability in POWERFUL) 2 else 1) >= stats.specialAttack
    BARRIER_MOVES[move.id]?.let {
        return when (it) {
            Barrier.REFLECT -> foe.hitsPhysically()
            Barrier.LIGHT_SCREEN -> !foe.hitsPhysically()
            Barrier.SAFEGUARD -> self.status == null
            Barrier.MIST -> self.stages.values.any { stage -> stage > 0 }
            Barrier.TAILWIND -> !state.reversed && self.speed(state.conditions()) < foe.speed(state.conditions())
            // These say it in their own file
            Barrier.AURORA_VEIL, Barrier.LUCKY_CHANT -> false
        }
    }
    return when (move.id) {
        in HAZARD_MOVES, BattleConfig.HAZE, "quick-guard", "wide-guard" -> true
        "gravity" -> !foe.grounded && self.moves.any { Pokedex.move(it.id).let { own -> own.type == "ground" } }
        "wonder-room" -> {
            val (hit, other) = foe.stats.defense to foe.stats.specialDefense
            if (self.hitsPhysically()) hit > other else other > hit
        }
        // The foe loses HP meanwhile
        "protect", "detect" ->
            foe.trapTurns > 0 || foe.status in setOf(Status.BURN, Status.POISON, Status.BAD_POISON)
        "crafty-shield" -> foe.lastUsed?.takeIf { it != BattleConfig.STRUGGLE }
            ?.let { Pokedex.move(it).run { damageClass == "status" && aimed } } == true
        MAT_BLOCK -> true
        in GUARD_MOVES -> GUARD_MOVES.getValue(move.id) in PUNISHING && (hasTouched(foe) || foe.wearsOut)
        BattleConfig.BATON_PASS -> self.stages.values.sum() >= 2 || self.substitute > 0
        in BattleConfig.DRIVING_OUT ->
            foe.stages.values.sum() >= 2 || state.side(SideId.PLAYER).hazards.isNotEmpty()
        else -> false
    }
}
