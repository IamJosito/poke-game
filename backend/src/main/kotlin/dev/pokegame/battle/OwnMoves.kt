package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

/** Turns Magnet Rise lasts, counting the one it is used in */
private const val MAGNET_RISE_TURNS = 5

/** The ends of turn Laser Focus and Lock-On last: that of the turn they are used in and that of the next one */
private const val AIM_TURNS = 2

/** It wakes up on the last count, so it sleeps for two of its turns */
private const val REST_TURNS = 3

/** Part of the maximum HP Aqua Ring and Ingrain give back */
private const val RECOVERY_PART = 16

private const val ACUPRESSURE_STAGES = 2

/** What Focus Energy adds to the critical rate of any move */
internal const val FOCUS_ENERGY_RATE = 2

/** Percent of the maximum HP, by the times it has stockpiled */
private val SWALLOWED = listOf(0, 25, 50, 100)

internal const val HEAL_PULSE = "heal-pulse"

/** Their user faints for somebody else, unlike Self-Destruct only if they work */
internal val PARTING_MOVES = setOf(FINAL_GAMBIT, "memento", "healing-wish", LUNAR_DANCE)

/** Moves that heal or improve their own user, and Memento, which nothing else in the rules covers */
internal val SELF_MOVES = setOf(
    "acupressure", "aqua-ring", "aromatherapy", HEAL_BELL, "belly-drum", "focus-energy", "healing-wish", "ingrain",
    "laser-focus", "lock-on", MIND_READER, "magnet-rise", "memento", "rest", "swallow",
    LUNAR_DANCE, MAGIC_COAT, REVIVAL_BLESSING, SHED_TAIL, SNATCH, SUBSTITUTE, WISH,
)

/** False when it does nothing; what stops it is told here and a plain failure is not */
internal fun BattleTurn.useOnItself(side: SideId, move: Move): Boolean {
    val worked = when (move.id) {
        "acupressure" -> pressPoint(side)
        "aqua-ring" -> !active(side).aquaRing && mark(side, MessageKey.AQUA_RING) { it.copy(aquaRing = true) }
        "aromatherapy" -> cureTeam(side)
        HEAL_BELL -> cureTeam(side, MessageKey.HEAL_BELL)
        "belly-drum" -> drum(side)
        "focus-energy" -> !active(side).focused && mark(side, MessageKey.PUMPED) { it.copy(focused = true) }
        "healing-wish" -> wish(side, move)
        "ingrain" -> !active(side).rooted && root(side)
        "laser-focus" -> mark(side, MessageKey.CONCENTRATING) { it.copy(laserTurns = AIM_TURNS) }
        "lock-on", MIND_READER -> active(side).lockTurns == 0 &&
            mark(side, MessageKey.LOCKED_ON) { it.copy(lockTurns = AIM_TURNS) }
        "magnet-rise" -> rise(side)
        "memento" -> leaveMemento(side, move)
        "rest" -> rest(side)
        LUNAR_DANCE -> wish(side, move)
        MAGIC_COAT -> wearCoat(side)
        REVIVAL_BLESSING -> bless(side)
        SHED_TAIL -> shedTail(side)
        SNATCH -> lieInWait(side)
        SUBSTITUTE -> makeSubstitute(side)
        WISH -> makeWish(side)
        else -> swallow(side)
    }
    if (!worked) message(MessageKey.FAILED, side)
    return worked
}

private fun BattleTurn.mark(side: SideId, told: MessageKey, change: (Combatant) -> Combatant): Boolean {
    update(side, change)
    message(told, side)
    return true
}

/** One of the stats that can still go up, accuracy and evasion too */
private fun BattleTurn.pressPoint(side: SideId): Boolean {
    val stats = Stat.entries.filter { active(side).stage(it) < BattleConfig.MAX_STAGE }
    if (stats.isEmpty()) return false
    boost(side, listOf(stats[random.nextInt(stats.size)] to ACUPRESSURE_STAGES), side)
    return true
}

/**
 * The whole team is cured, also those that are not out; only the one that is out is told. Those that are
 * Soundproof do not hear a Heal Bell, unless they are who rings it
 */
internal fun BattleTurn.cureTeam(side: SideId, told: MessageKey = MessageKey.AROMATHERAPY): Boolean {
    val cured = state.team(side).curable(told == MessageKey.HEAL_BELL)
    if (cured.isEmpty()) return false
    message(told, side)
    cure(side)
    val team = state.team(side)
    setTeam(
        side,
        team.copy(
            members = team.members.mapIndexed { index, it ->
                if (index in cured) it.copy(status = null, statusTurns = 0) else it
            },
        ),
    )
    return true
}

/** Those a move that cures the whole team would do something for, which some do not hear if it is a [bell] */
private fun Team.curable(bell: Boolean): List<Int> = members.indices.filter {
    members[it].ailing && (!bell || it == active || members[it].ability != "soundproof")
}

internal val Combatant.ailing: Boolean get() = status != null && !fainted

private fun BattleTurn.drum(side: SideId): Boolean {
    val user = active(side)
    if (!user.canDrum) return false
    hurt(side, user.stats.hp / 2, DamageSource.SACRIFICE, direct = true)
    message(MessageKey.BELLY_DRUM, side)
    boost(side, listOf(Stat.ATTACK to 2 * BattleConfig.MAX_STAGE), side)
    return true
}

private val Combatant.canDrum: Boolean
    get() = stats.hp > 1 && hp * 2 > stats.hp && stage(Stat.ATTACK) < BattleConfig.MAX_STAGE

/** Roots also bring down whoever was in the air */
private fun BattleTurn.root(side: SideId): Boolean =
    mark(side, MessageKey.INGRAINED) { it.copy(rooted = true) }

private fun BattleTurn.rise(side: SideId): Boolean {
    if (active(side).levitating > 0 || active(side).broughtDown) return false
    return mark(side, MessageKey.MAGNET_RISE) { it.copy(levitating = MAGNET_RISE_TURNS) }
}

/** Its user faints even if the stats of the target cannot go any lower */
private fun BattleTurn.leaveMemento(side: SideId, move: Move): Boolean {
    boost(side.other, listOf(Stat.ATTACK to -2, Stat.SPECIAL_ATTACK to -2), side)
    faintFrom(side, move)
    return true
}

/** It fails with nobody to leave the wish to */
private fun BattleTurn.wish(side: SideId, move: Move): Boolean {
    if (state.team(side).bench.isEmpty()) return false
    state = if (move.id == LUNAR_DANCE) {
        state.copy(moonlit = state.moonlit + side)
    } else {
        state.copy(wishes = state.wishes + side)
    }
    faintFrom(side, move)
    return true
}

/** The wish waits for one that needs it, and heals it before it steps on any hazard */
internal fun BattleTurn.grantWish(side: SideId) {
    val target = active(side)
    if (side !in state.wishes || target.fainted || (target.hp == target.stats.hp && target.status == null)) return
    state = state.copy(wishes = state.wishes - side)
    message(MessageKey.WISH_GRANTED, side)
    heal(side, target.stats.hp)
    cure(side)
}

/** What keeps the ability of [user] from letting it sleep, on its own account */
private fun BattleState.sleepless(user: Combatant): Boolean =
    Status.SLEEP in ABILITIES[user.ability]?.blocksStatus.orEmpty() ||
        (user.ability == "leaf-guard" && conditions().over(user)?.sunny == true)

private fun BattleState.canRest(user: Combatant): Boolean = user.status != Status.SLEEP &&
    user.hp < user.stats.hp && !uproaring() && !conditions().prevents(Status.SLEEP, user)

/** The sleep takes the place of any other status */
private fun BattleTurn.rest(side: SideId): Boolean {
    val user = active(side)
    if (!state.canRest(user)) return false
    if (state.sleepless(user)) {
        announce(side)
        return false
    }
    update(side) { it.copy(status = Status.SLEEP, statusTurns = REST_TURNS) }
    emit(StatusApplied(side, Status.SLEEP))
    heal(side, user.stats.hp)
    return true
}

/** What was stockpiled is gone even if there was nothing to heal */
private fun BattleTurn.swallow(side: SideId): Boolean {
    val user = active(side)
    val healed = heal(side, maxOf(user.stats.hp * SWALLOWED[user.stockpile] / 100, 1))
    spendStockpile(side)
    return healed
}

/** Spit Up and Swallow use all of it, and the defenses it had raised go down with it */
internal fun BattleTurn.spendStockpile(side: SideId) {
    val user = active(side)
    if (user.stockpile == 0 || user.fainted) return
    update(side) { it.copy(stockpile = 0, stockpileRaises = emptyMap()) }
    message(MessageKey.STOCKPILE_ENDED, side)
    boost(side, user.stockpileRaises.map { (stat, raised) -> stat to -raised }, side)
}

/** Whether its roots, or its ability, keep what [by] does from sending this one out */
internal fun Combatant.staysPut(by: Combatant): Boolean = rooted || rulesAgainst(by)?.anchored == true

/** [staysPut], which is told */
internal fun BattleTurn.staysPut(side: SideId, by: Combatant): Boolean {
    val target = active(side)
    if (target.fainted || !target.staysPut(by)) return false
    if (target.rulesAgainst(by)?.anchored == true) {
        announce(side)
        message(MessageKey.ANCHORED, side)
    } else {
        message(MessageKey.ROOTED, side)
    }
    return true
}

/** At the end of a turn, what Aqua Ring and Ingrain give back */
internal fun BattleTurn.recoverByItself(side: SideId) {
    val part = fed(side, maxOf(active(side).stats.hp / RECOVERY_PART, 1))
    if (active(side).aquaRing) heal(side, part, HealSource.AQUA_RING)
    if (active(side).rooted) heal(side, part, HealSource.INGRAIN)
}

/** At the end of a turn, what its own moves have left on [side] gets closer to its end */
internal fun BattleTurn.wearOffOwnMoves(side: SideId) {
    val user = active(side)
    if (user.fainted) return
    update(side) {
        it.copy(
            levitating = maxOf(it.levitating - 1, 0),
            laserTurns = maxOf(it.laserTurns - 1, 0),
            lockTurns = maxOf(it.lockTurns - 1, 0),
            lifted = maxOf(it.lifted - 1, 0),
        )
    }
    if (user.lifted == 1) message(MessageKey.LIFT_ENDED, side)
    if (user.levitating == 1) message(MessageKey.MAGNET_RISE_ENDED, side)
}

/** Whether this turn it wakes up before moving, so Sleep Talk would fail */
internal val Combatant.aboutToWake: Boolean get() = statusTurns <= if (ability == "early-bird") 2 else 1

/** Whether the AI would use [move] to get back a good part of its HP */
internal fun recovers(move: Move, self: Combatant): Boolean = when {
    move.damageClass != "status" || move.id == HEAL_PULSE || move.id == FLORAL_HEALING -> false
    move.id == PAIN_SPLIT || move.id == STRENGTH_SAP -> self.hp * 2 <= self.stats.hp
    move.id == "rest" -> self.hp * 3 <= self.stats.hp
    move.id == WISH -> self.hp * 2 <= self.stats.hp
    move.id == "swallow" -> self.hp * 2 <= self.stats.hp && self.stockpile > 1
    else -> move.effect.healing > 0 && self.hp * 2 <= self.stats.hp
}

/** Whether [move] would give back the kind of hit the foe has last used */
internal fun answers(move: Move, foe: Combatant): Boolean {
    val last = foe.lastUsed?.takeIf { it != BattleConfig.STRUGGLE }?.let(Pokedex::move) ?: return false
    if (givesBack(move, last)) return true
    return move.id in PARRYING_MOVES && last.damageClass == if (move.id == COUNTER) "physical" else "special"
}

/** Whether there is no use at all in the rival using [move] now, for what it does to itself or to its HP */
internal fun pointlessForItself(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val full = self.hp == self.stats.hp
    return when (move.id) {
        "acupressure" -> Stat.entries.none(self::gains)
        "aqua-ring" -> self.aquaRing
        "aromatherapy" -> state.rival.members.none { it.ailing }
        HEAL_BELL -> state.rival.curable(bell = true).isEmpty()
        "belly-drum" -> !self.canDrum || !self.gains(Stat.ATTACK)
        "focus-energy" -> self.focused
        "ingrain" -> self.rooted
        "laser-focus" -> self.laserTurns > 0
        "lock-on", MIND_READER -> self.lockTurns > 0
        "magnet-rise" -> self.levitating > 0 || self.broughtDown || !self.grounded
        "rest" -> !state.canRest(self) || state.sleepless(self)
        "swallow" -> self.stockpile == 0 || full
        "spit-up" -> self.stockpile == 0
        SLEEP_TALK -> self.status != Status.SLEEP
        // It would only help the foe
        HEAL_PULSE, FLORAL_HEALING -> true
        // With nobody left it would lose
        FINAL_GAMBIT, "memento" -> state.rival.bench.isEmpty()
        "healing-wish" -> state.rival.bench.none { index ->
            state.rival.members[index].let { it.hp < it.stats.hp || it.ailing }
        }
        in PARRYING_MOVES -> foe.moves.map { Pokedex.move(it.id) }.none {
            it.damageClass == if (move.id == COUNTER) "physical" else "special"
        }
        else -> unaffected(move, self, foe) || (move.knocksOut && foe.abilityAgainst(self) == "sturdy") ||
            (move.damageClass == "status" && move.effect.healing > 0 && full && move.id !in CURING_MOVES)
    }
}

/** Whether a rival that thinks finds [move], one of [SELF_MOVES] that is not pointless, worth a turn */
internal fun worthwhileForItself(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val own = self.moves.map { Pokedex.move(it.id) }
    return when (move.id) {
        "aqua-ring", "ingrain", "focus-energy" -> true
        "acupressure" -> self.stages.values.sum() < 2 * ACUPRESSURE_STAGES
        "aromatherapy" -> self.status != null || state.rival.members.count { it.ailing } > 1
        HEAL_BELL -> self.status != null || state.rival.curable(bell = true).size > 1
        "belly-drum" -> self.hp * 4 > self.stats.hp * 3 && own.any { it.damageClass == "physical" }
        "lock-on", MIND_READER -> own.any { it.knocksOut || (it.power != null && (it.accuracy ?: 100) <= 70) }
        SUBSTITUTE, SHED_TAIL -> worthwhileSubstitute(state, move)
        MAGIC_COAT, SNATCH -> worthwhileToTake(state, move)
        REVIVAL_BLESSING, WISH -> worthwhileToLeave(state, move)
        "magnet-rise" -> foe.moves.map { Pokedex.move(it.id) }.any { it.type == "ground" && it.damageClass != "status" }
        // The others are for when it has few HP left
        else -> false
    }
}
