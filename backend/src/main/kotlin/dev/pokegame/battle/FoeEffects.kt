package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.Serializable

/** Turns each one lasts, counting the end of the one it is set in when its target has yet to move */
private const val DISABLE_TURNS = 4
private const val ENCORE_TURNS = 3
private const val TAUNT_TURNS = 3

/** The ends of turn until a Yawn puts its target to sleep, and those a Perish Song leaves */
private const val YAWN_TURNS = 2
private const val PERISH_TURNS = 4

/** Parts of the maximum HP */
private const val SEED_PART = 8
private const val CURSE_PART = 4
private const val SPITE_PP = 4

/** What is left of a Perish Song in the turn it ends */
private const val LAST_PERISH_TURN = 1

/** The move Encore makes its target repeat for [turns] more */
@Serializable
data class Encored(val move: String, val turns: Int)

/** Why a move with PP left cannot be chosen */
@Serializable
enum class BlockReason {
    ENCORED,
    DISABLED,
    TAUNTED,
    SEALED,

    /** A choice item only allows the move it has used first */
    CHOICE,

    /** Assault Vest does not allow status moves */
    VEST,

    /** It needs a berry it does not hold, or has not eaten */
    BERRY,

    /** Blood Moon and Gigaton Hammer cannot be used twice in a row */
    RECENT,

    /** Its throat is hurt, so it cannot use sounds */
    SILENCED,

    /** It cannot recover HP, nor use the moves that do it */
    HEALING,

    /** Tormented, it cannot use the same one twice in a row */
    TORMENTED,
    ;

    /** What is told when it stops a move that had already been chosen; none for those that only count as it chooses */
    internal val stops: MessageKey?
        get() = when (this) {
            DISABLED -> MessageKey.DISABLED_STOPS
            TAUNTED -> MessageKey.TAUNT_STOPS
            SEALED -> MessageKey.SEAL_STOPS
            SILENCED -> MessageKey.SILENCE_STOPS
            HEALING -> MessageKey.HEAL_BLOCK_STOPS
            else -> null
        }
}

/** [turns] are those it will still last, unknown when it depends on who is in front; [move] is the one to repeat */
data class Block(val reason: BlockReason, val turns: Int? = null, val move: String? = null)

/** Moves that leave something on the Pokémon in front, or on both, which nothing else in the rules covers */
internal val FOE_EFFECT_MOVES = setOf(
    "block", "curse", "destiny-bond", "disable", "encore", "gastro-acid", "imprison", "leech-seed", "mean-look",
    "perish-song", "soak", "spite", "taunt", "worry-seed", "yawn",
)

internal const val PERISH_SONG = "perish-song"
internal const val CURSE = "curse"

/** Moves Encore cannot repeat, as they would use another one or it again */
private val UNREPEATABLE = BOSS_MOVES + setOf(
    ASSIST, "copycat", "encore", ME_FIRST, "metronome", "mimic", MIRROR_MOVE, NATURE_POWER, "sleep-talk", BattleConfig.STRUGGLE, BattleConfig.TRANSFORM,
)

/** The move Encore makes this one use, while it still knows it */
internal val Combatant.repeating: Encored? get() = encored?.takeIf { moves.any { move -> move.id == it.move } }

/** What keeps the active Pokémon of [side] from using [move], its PP aside; the first one that counts */
fun BattleState.blockOf(side: SideId, move: String): Block? {
    val user = team(side).current
    val foe = team(side.other).current
    user.repeating?.let { if (it.move != move) return Block(BlockReason.ENCORED, it.turns, it.move) }
    return stopOf(user, foe, move)
}

/** [blockOf] without Encore, which does not stop a move but changes it */
private fun stopOf(user: Combatant, foe: Combatant, move: String): Block? = when {
    user.disabled?.move == move -> Block(BlockReason.DISABLED, user.disabled.turns)
    user.tauntTurns > 0 && Pokedex.move(move).damageClass == "status" -> Block(BlockReason.TAUNTED, user.tauntTurns)
    foe.sealing && !foe.fainted && foe.moves.any { it.id == move } -> Block(BlockReason.SEALED)
    gagOf(user, move) != null -> gagOf(user, move)
    move in NOT_TWICE && user.lastMove == move -> Block(BlockReason.RECENT)
    Volatile.TORMENTED in user.volatiles && user.lastMove == move -> Block(BlockReason.TORMENTED)
    // These two only count as it chooses, so what comes from another move or from an Encore goes on
    user.tiedTo.let { it != null && it != move } -> Block(BlockReason.CHOICE, move = user.tiedTo)
    user.vestStops(move, Pokedex.move(move).damageClass) -> Block(BlockReason.VEST)
    needsBerry(move, user) -> Block(BlockReason.BERRY)
    else -> null
}

/** Whether the member of [side] at [index] may use [move]: with PP left, nothing against it and, to Teleport, a bench */
fun BattleState.canUse(side: SideId, index: Int, move: BattleMove): Boolean {
    val team = team(side)
    return move.pp > 0 && !team.members[index].tooHeavyFor(move.id) &&
        (index != team.active || blockOf(side, move.id) == null) &&
        (move.id != BattleConfig.TELEPORT || team.members.indices.any { it != index && !team.members[it].fainted })
}

/** The moves the one fighting may use; with none it Struggles */
fun BattleState.usableMoves(side: SideId): List<BattleMove> =
    team(side).current.moves.filter { canUse(side, team(side).active, it) }

/** Tells why [side] cannot use the move it was about to; it may have been set after it was chosen */
internal fun BattleTurn.stopped(side: SideId, move: String): Boolean {
    if (move == BattleConfig.STRUGGLE) return false
    val key = stopOf(active(side), active(side.other), move)?.reason?.stops ?: return false
    emit(Message(key, side, move = move))
    return true
}

/** Whether [side] has a move left to use in this turn */
private fun BattleTurn.willMove(side: SideId): Boolean =
    side !in done && side !in dragged && !active(side).fainted && actions[side] is Action.UseMove

/** False when it does nothing; what stops it is told here and a plain failure is not */
internal fun BattleTurn.useFoeEffect(side: SideId, move: Move): Boolean {
    val target = side.other
    val worked = when (move.id) {
        "leech-seed" -> seed(target) ?: return false
        "taunt" -> taunt(target) ?: return false
        "yawn" -> makeDrowsy(side) ?: return false
        "disable" -> disable(target)
        "encore" -> encore(target)
        "spite" -> spite(target)
        "gastro-acid" -> dissolveAbility(target) ?: return false
        "worry-seed" -> worry(target) ?: return false
        "soak" -> soak(target)
        "block", "mean-look" -> hold(target) ?: return false
        CURSE -> curseFoe(side)
        "destiny-bond" -> bond(side)
        else -> seal(side)
    }
    if (!worked) message(MessageKey.FAILED, side)
    return worked
}

/** Null when its type keeps it off */
internal fun BattleTurn.seed(target: SideId): Boolean? {
    if ("grass" in active(target).types) return noEffect(target)
    if (active(target).seeded) return false
    update(target) { it.copy(seeded = true) }
    message(MessageKey.SEEDED, target)
    return true
}

internal fun BattleTurn.noEffect(target: SideId): Boolean? {
    message(MessageKey.NO_EFFECT, target)
    return null
}

private fun BattleTurn.taunt(target: SideId): Boolean? {
    val foe = active(target)
    if (foe.abilityAgainst(active(target.other)) == "oblivious") {
        announce(target)
        return noEffect(target)
    }
    if (foe.tauntTurns > 0) return false
    // One that has just come out counts this turn even if it is not going to move
    val turns = if (willMove(target) || target in arrived) TAUNT_TURNS else TAUNT_TURNS + 1
    update(target) { it.copy(tauntTurns = turns) }
    message(MessageKey.TAUNTED, target)
    return true
}

/** Null when an ability or Safeguard keep it off. Misty Terrain only stops the sleep that comes later */
private fun BattleTurn.makeDrowsy(side: SideId): Boolean? {
    val target = side.other
    val foe = active(target)
    if (foe.status != null || foe.drowsy > 0) return false
    if (conditions.terrain == Terrain.ELECTRIC && foe.grounded) return false
    if (abilityKeepsOff(target, Status.SLEEP, side)) {
        announce(target)
        return noEffect(target)
    }
    if (shelters(Barrier.SAFEGUARD, target, side)) {
        holds(Barrier.SAFEGUARD, target)
        return null
    }
    update(target) { it.copy(drowsy = YAWN_TURNS) }
    message(MessageKey.DROWSY, target)
    return true
}

/** The slot of the last move [target] has used, when it still has PP */
private fun BattleTurn.lastMoveOf(target: SideId): BattleMove? =
    active(target).let { foe -> foe.moves.firstOrNull { it.id == foe.lastMove && it.pp > 0 } }

private fun BattleTurn.disable(target: SideId): Boolean {
    val last = lastMoveOf(target) ?: return false
    if (active(target).disabled != null) return false
    val turns = if (willMove(target)) DISABLE_TURNS else DISABLE_TURNS + 1
    update(target) { it.copy(disabled = Disabled(last.id, turns)) }
    emit(Message(MessageKey.DISABLED, target, move = last.id))
    return true
}

private fun BattleTurn.encore(target: SideId): Boolean {
    val last = lastMoveOf(target) ?: return false
    if (active(target).encored != null || last.id in UNREPEATABLE) return false
    val turns = if (willMove(target)) ENCORE_TURNS else ENCORE_TURNS + 1
    update(target) { it.copy(encored = Encored(last.id, turns)) }
    emit(Message(MessageKey.ENCORED, target, move = last.id))
    return true
}

internal fun BattleTurn.spite(target: SideId, amount: Int = SPITE_PP): Boolean {
    val last = lastMoveOf(target) ?: return false
    val lost = minOf(last.pp, amount)
    update(target) { foe ->
        foe.copy(moves = foe.moves.map { if (it.id == last.id) it.copy(pp = it.pp - lost) else it })
    }
    emit(Message(MessageKey.SPITED, target, move = last.id, amount = lost))
    return true
}

/** Null when an Ability Shield keeps it off */
internal fun BattleTurn.dissolveAbility(target: SideId): Boolean? {
    if (active(target).abilityGone || active(target).baseAbility in PERMANENT) return false
    if (shieldsAbility(target)) return null
    loseAbility(target, Message(MessageKey.ABILITY_GONE, target)) { it.copy(abilityGone = true) }
    return true
}

/** Its ability becomes Insomnia, which also wakes it up; null when an Ability Shield keeps it off */
private fun BattleTurn.worry(target: SideId): Boolean? {
    val before = active(target).baseAbility
    if (before == "insomnia" || before == TRUANT || before in PERMANENT) return false
    if (shieldsAbility(target)) return null
    loseAbility(target, Message(MessageKey.WORRIED, target)) { it.copy(abilityOverride = "insomnia") }
    learn(target, "insomnia")
    if (active(target).status == Status.SLEEP) cure(target)
    return true
}

/** The ability of [side] stops working, and with it what only lasted while it did */
internal fun BattleTurn.loseAbility(side: SideId, told: Message, change: (Combatant) -> Combatant) {
    val lost = active(side).ability
    unmask(side)
    update(side) {
        change(it).run {
            copy(
                flashFired = false,
                entryPending = false,
                slowTurns = 0,
                volatiles = volatiles - Volatile.UNBURDENED - Volatile.LOAFING - Volatile.RECOLOURED,
            )
        }
    }
    emit(told)
    settleWeather()
    settleForms()
    if (lost == "neutralizing-gas" && active(side.other).suppressed) {
        update(side.other) { it.copy(suppressed = false) }
        message(MessageKey.GAS_ENDED, side)
        runEntry(side.other)
    }
}

private fun BattleTurn.soak(target: SideId): Boolean {
    if (active(target).types == listOf("water") || active(target).setInItsTypes) return false
    update(target) { it.retyped(listOf("water")) }
    message(MessageKey.SOAKED, target)
    return true
}

internal fun BattleTurn.hold(target: SideId): Boolean? {
    if ("ghost" in active(target).types) return noEffect(target)
    if (active(target).held) return false
    update(target) { it.copy(held = true) }
    message(MessageKey.CANNOT_LEAVE, target)
    return true
}

/** What Curse does for those that are not Ghosts */
internal fun BattleTurn.curseItself(side: SideId): Boolean {
    boost(side, listOf(Stat.SPEED to -1, Stat.ATTACK to 1, Stat.DEFENSE to 1), side)
    return true
}

/** A Ghost gives up half its HP, even if it is all it has */
private fun BattleTurn.curseFoe(side: SideId): Boolean {
    val target = side.other
    if (active(target).cursed) return false
    update(target) { it.copy(cursed = true) }
    hurt(side, maxOf(active(side).stats.hp / 2, 1), DamageSource.SACRIFICE, direct = true)
    message(MessageKey.CURSED, target)
    return true
}

/** It cannot be used twice in a row */
private fun BattleTurn.bond(side: SideId): Boolean {
    if (side in bonds) return false
    update(side) { it.copy(bonded = true) }
    message(MessageKey.BOND_READY, side)
    return true
}

private fun BattleTurn.seal(side: SideId): Boolean {
    if (active(side).sealing) return false
    update(side) { it.copy(sealing = true) }
    message(MessageKey.SEALING, side)
    return true
}

/** Everybody out hears it, but for a Soundproof one in front or one that is out of reach */
internal fun BattleTurn.singPerish(side: SideId, move: Move): Boolean {
    val foe = active(side.other)
    val sure = active(side).ability == "no-guard" || foe.ability == "no-guard"
    var reached = false
    var deaf = false
    if (!foe.fainted && (sure || reaches(move, foe))) {
        deaf = foe.abilityAgainst(active(side)) == "soundproof"
        reached = !deaf
    }
    val hearers = listOfNotNull(side, side.other.takeIf { reached }).filter { active(it).perish == 0 }
    if (hearers.isEmpty() && !deaf) {
        message(MessageKey.FAILED, side)
        return false
    }
    hearers.forEach { hearer ->
        update(hearer) {
            it.copy(perish = PERISH_TURNS, volatiles = if (hearer == side) it.volatiles + Volatile.SINGER else it.volatiles - Volatile.SINGER)
        }
    }
    if (hearers.isNotEmpty()) message(MessageKey.PERISH_SONG, side)
    if (deaf) {
        announce(side.other)
        message(MessageKey.NO_EFFECT, side.other)
    }
    return true
}

/** Whether [side], which a move has just knocked out, takes the one that did it along */
internal fun BattleTurn.takeAlong(side: SideId): Boolean {
    val other = side.other
    if (!active(side).bonded || side !in knockedOut || active(other).fainted) return false
    message(MessageKey.BOND_TAKES, side)
    hurt(other, active(other).hp, DamageSource.DESTINY_BOND, direct = true)
    return true
}

/** At the end of a turn, Leech Seed gives to whoever is in front what it takes */
internal fun BattleTurn.drainSeed(side: SideId) {
    val target = active(side)
    val other = side.other
    if (!target.seeded || target.fainted || active(other).fainted) return
    val taken = hurt(side, maxOf(target.stats.hp / SEED_PART, 1), DamageSource.LEECH_SEED)
    if (taken == 0) return
    if (target.ability == "liquid-ooze") {
        announce(side)
        hurt(other, fed(other, taken), DamageSource.ABILITY)
    } else {
        heal(other, fed(other, taken), HealSource.LEECH_SEED)
    }
}

internal fun BattleTurn.curseDamage(side: SideId) {
    val target = active(side)
    if (!target.cursed || target.fainted) return
    hurt(side, maxOf(target.stats.hp / CURSE_PART, 1), DamageSource.CURSE)
}

/** At the end of a turn, what limits the moves of [side] gets closer to its end */
internal fun BattleTurn.wearOffTaunt(side: SideId) {
    val left = active(side).tauntTurns - 1
    if (left < 0 || active(side).fainted) return
    update(side) { it.copy(tauntTurns = left) }
    if (left == 0) message(MessageKey.TAUNT_ENDED, side)
}

/** It also ends once the move runs out of PP */
internal fun BattleTurn.wearOffEncore(side: SideId) {
    val encored = active(side).encored ?: return
    if (active(side).fainted) return
    val left = encored.turns - 1
    val empty = active(side).moves.none { it.id == encored.move && it.pp > 0 }
    update(side) { it.copy(encored = if (left > 0 && !empty) encored.copy(turns = left) else null) }
    if (left == 0 || empty) message(MessageKey.ENCORE_ENDED, side)
}

/** The sleep of a Yawn, which Safeguard no longer stops */
internal fun BattleTurn.dozeOff(side: SideId) {
    val left = active(side).drowsy - 1
    if (left < 0 || active(side).fainted) return
    update(side) { it.copy(drowsy = left) }
    if (left == 0) inflict(side, Status.SLEEP, from = side, yawned = true)
}

/** The count of Perish Song; those it ends for faint one by one, so the last one standing wins */
internal fun BattleTurn.countPerish(order: List<SideId>): List<SideId> {
    val counting = order.filter { active(it).perish > 0 && !active(it).fainted }
    counting.forEach { side ->
        update(side) { it.copy(perish = it.perish - 1) }
        emit(Message(MessageKey.PERISH_COUNT, side, amount = active(side).perish))
    }
    return counting.filter { active(it).perish == 0 }
}

internal fun BattleTurn.perish(side: SideId) {
    hurt(side, active(side).hp, DamageSource.PERISH_SONG, direct = true)
}

/** Rapid Spin also gets rid of the seeds */
internal fun BattleTurn.shakeSeeds(side: SideId) {
    if (!active(side).seeded) return
    update(side) { it.copy(seeded = false) }
    message(MessageKey.SEED_GONE, side)
}

/** Whether there is no use at all in the rival using [move], one of [FOE_EFFECT_MOVES], now */
internal fun pointlessOnFoe(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val last = foe.moves.firstOrNull { it.id == foe.lastMove && it.pp > 0 }
    return when (move.id) {
        "leech-seed" -> foe.seeded || "grass" in foe.types
        "taunt" -> foe.tauntTurns > 0 || foe.ability == "oblivious" ||
            foe.moves.none { Pokedex.move(it.id).damageClass == "status" }
        "yawn" -> foe.status != null || foe.drowsy > 0 ||
            Status.SLEEP in ABILITIES[foe.ability]?.blocksStatus.orEmpty()
        "disable" -> foe.disabled != null || last == null
        "encore" -> foe.encored != null || last == null || last.id in UNREPEATABLE
        "spite" -> last == null
        "gastro-acid" -> foe.abilityGone || !foe.worthSpoiling
        // An ability with no effect is no loss either
        "worry-seed" -> !foe.worthSpoiling || foe.ability == "insomnia"
        "soak" -> foe.types == listOf("water") || foe.setInItsTypes
        "block", "mean-look" -> state.trapped(SideId.PLAYER) || "ghost" in foe.types || foe.carries(SHED_SHELL) ||
            (state.player.bench.isEmpty() && !state.rules.canFlee)
        CURSE -> if ("ghost" in self.types) {
            foe.cursed || self.hp * 2 <= self.stats.hp
        } else {
            self.stage(Stat.ATTACK) + self.stage(Stat.DEFENSE) >= 2 * BattleConfig.MAX_STAGE
        }
        // With nobody to leave to, it would only end itself
        PERISH_SONG -> foe.perish > 0 || self.perish > 0 || state.rival.bench.isEmpty()
        "destiny-bond" -> self.bonded
        else -> self.sealing || self.moves.none { own -> foe.moves.any { it.id == own.id } }
    }
}

/** Whether a rival that thinks finds [move], which is not [pointlessOnFoe], worth a turn */
internal fun worthwhileOnFoe(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val last = foe.lastMove?.takeIf { it != BattleConfig.STRUGGLE }?.let(Pokedex::move)
    return when (move.id) {
        "leech-seed", "yawn", "disable", "gastro-acid", "imprison", "worry-seed" -> true
        "taunt" -> foe.moves.count { Pokedex.move(it.id).damageClass == "status" } >= 2 || last?.damageClass == "status"
        // Made to repeat what does no harm
        "encore" -> last?.damageClass == "status"
        "spite" -> foe.moves.any { it.id == foe.lastMove && it.pp <= SPITE_PP }
        "soak" -> self.moves.map { Pokedex.move(it.id) }.any {
            it.damageClass != "status" && effectiveness(it.type, listOf("water")) > 1 &&
                effectiveness(it.type, foe.types) <= 1
        }
        // It loses HP meanwhile
        "block", "mean-look" -> foe.seeded || foe.cursed || foe.perish > 0
        CURSE -> "ghost" in self.types || self.stages.isEmpty()
        PERISH_SONG -> state.trapped(SideId.PLAYER) ||
            state.rival.bench.size > state.player.bench.size
        // Only when it is about to fall
        else -> false
    }
}

/** Whether the rival is on the last turn of a Perish Song and somebody can take its place */
internal fun BattleState.leavesBeforePerishing(): Boolean =
    rival.current.perish == LAST_PERISH_TURN && rival.bench.isNotEmpty() && !trapped(SideId.RIVAL)
