package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Effectiveness
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

private val SELF_TARGETS = setOf("user", "user-and-allies", "users-field", "user-or-ally")

private val AILMENTS = mapOf(
    "burn" to Status.BURN,
    "paralysis" to Status.PARALYSIS,
    "sleep" to Status.SLEEP,
    "poison" to Status.POISON,
    "freeze" to Status.FREEZE,
    "confusion" to Status.CONFUSION,
)

/** The active Pokémon of [side] uses the move of [chosen], or Struggles when it has none to use */
internal fun BattleTurn.useMove(side: SideId, chosen: String) {
    if (heldAloft(side)) return
    val lock = active(side).lock
    if (lock?.kind == LockKind.RECHARGE) {
        update(side) { it.copy(lock = null) }
        rested(side)
        message(MessageKey.RECHARGING, side)
        return
    }
    // Doing anything else, or nothing at all, starts the count again
    guardStreaks[side] = active(side).guardStreak
    if (active(side).bonded) bonds += side
    update(side) { it.copy(guardStreak = 0, bonded = false, volatiles = it.volatiles - Volatile.RAGING - Volatile.EXPOSED - Volatile.GRUDGING - Volatile.EAGER) }
    val firstTurn = !active(side).acted
    val repeated = active(side).repeating?.move?.takeIf { chosen != BattleConfig.STRUGGLE }
    val id = lock?.move ?: repeated ?: chosen
    update(side) { it.copy(acted = true) }
    if (!canAct(side, id)) {
        interrupt(side)
        return
    }
    if (active(side).tooHeavyFor(id)) {
        emit(BattleEvent.Message(MessageKey.GRAVITY_STOPS, side, move = id))
        interrupt(side)
        return
    }
    if (id == BattleConfig.STRUGGLE) {
        struggle(side)
        return
    }
    if (lock == null && active(side).moves.none { it.id == id && it.pp > 0 }) {
        // Spite has just taken the last ones
        emit(BattleEvent.Message(MessageKey.NO_PP_LEFT, side, move = id))
        interrupt(side)
        return
    }
    moved += side
    val before = state.lastMove
    update(side) { it.copy(lastMove = id) }
    leaveTrace(side, id)
    tie(side, id)
    if (lock == null) {
        val cost = ppCost(side, Pokedex.move(id))
        update(side) { user ->
            user.copy(moves = user.moves.map { if (it.id == id) it.copy(pp = maxOf(it.pp - cost, 0)) else it })
        }
        if (startCharging(side, id)) return
    } else if (lock.kind == LockKind.CHARGE) {
        update(side) { it.copy(lock = null) }
    } else if (lock.kind == LockKind.BIDE && keepsBiding(side, lock)) {
        return
    }
    val move = wield(side, id)
    announcePinch(side, move)
    emit(MoveUsed(side, id))
    if (lock == null) hurry(side, chosen)
    if (id in CALLING_MOVES) {
        callAnother(side, move, before, firstTurn)
    } else {
        afterMove(side, move, performed(side, move, firstTurn), lock)
    }
}

/** What Copycat and Conversion 2 look at, which cares about the type it is used with */
private fun BattleTurn.leaveTrace(side: SideId, move: String) {
    val type = if (move == BattleConfig.STRUGGLE) {
        "normal"
    } else {
        Pokedex.move(move).usedBy(active(side), active(side.other), conditions).type
    }
    update(side) { it.copy(lastUsed = move, lastUsedType = type) }
    state = state.copy(lastMove = move)
}

/** Metronome, Copycat, Sleep Talk and the like make [side] use another move, which costs nothing more */
private fun BattleTurn.callAnother(side: SideId, caller: Move, before: String?, firstTurn: Boolean) {
    val id = calledBy(side, caller, before)
    if (id == null) {
        message(MessageKey.FAILED, side)
        afterMove(side, caller, worked = false, lock = null)
        return
    }
    update(side) { it.copy(usedMoves = it.usedMoves + caller.id) }
    leaveTrace(side, id)
    if (active(side).tooHeavyFor(id)) {
        emit(BattleEvent.Message(MessageKey.GRAVITY_STOPS, side, move = id))
        interrupt(side)
        return
    }
    if (gagged(side, id)) {
        interrupt(side)
        return
    }
    if (startCharging(side, id, called = true)) return
    // It goes with the priority of the one that has called it, when it is a Prankster that has raised it
    val move = wield(side, id).let { if (Volatile.EAGER in active(side).volatiles) it.copy(priority = caller.priority) else it }
    announcePinch(side, move)
    emit(MoveUsed(side, id, called = true))
    if (caller.id == ME_FIRST) update(side) { it.copy(volatiles = it.volatiles + Volatile.HASTENED) }
    afterMove(side, move, performed(side, move, firstTurn), lock = null)
}

/** Curse is for its user unless it is a Ghost */
internal fun targetsSelf(move: Move, user: Combatant) = move.damageClass == "status" &&
    (move.target in SELF_TARGETS || (move.id == CURSE && "ghost" !in user.types))

/** Pressure makes the moves against it, and those that seal its own, cost twice as much */
private fun BattleTurn.ppCost(side: SideId, move: Move): Int {
    val against = (!targetsSelf(move, active(side)) && move.id != BIDE) || move.id == "imprison" || move.id == SNATCH
    val pressed = against && !active(side.other).fainted && active(side.other).ability == "pressure"
    return if (pressed) 2 else 1
}

/** True when the ability of the target takes the move instead of it */
private fun BattleTurn.absorbed(side: SideId, move: Move): Boolean {
    val target = side.other
    val defender = active(target)
    val ability = defender.abilityAgainst(active(side))
    if (move.id == THOUSAND_ARROWS && ability == "levitate") return false
    val rules = ABILITIES[ability] ?: return false
    if (!rules.takes(move, active(side), defender, conditions.weather)) return false
    announce(target)
    rules.absorbed(this, target)
    return true
}

/** Whether [side] is not going to use any move later in this turn */
internal fun BattleTurn.hasActed(side: SideId): Boolean = side in done || actions[side] !is Action.UseMove

/**
 * [perform], after which nothing that was thrown stays in the hands of [side], nor anybody up in the air.
 * [taken] when it is a move of the other one that has been given back or stolen
 */
internal fun BattleTurn.performed(side: SideId, move: Move, firstTurn: Boolean, taken: Boolean = false): Boolean {
    update(side) { it.wielding(move) }
    return perform(side, move, firstTurn, taken).also {
        update(side) { user -> user.doneWielding() }
        letGo(side)
        if (move.id == SKY_DROP) letFall(side.other, told = false)
    }
}

/** False when the move missed or failed */
private fun BattleTurn.perform(side: SideId, move: Move, firstTurn: Boolean, taken: Boolean): Boolean {
    if (!taken) insist(side, move.id)
    if (blownUp(side, move)) return false
    val self = targetsSelf(move, active(side))
    val targetSide = if (self) side else side.other
    if (move.id == "focus-punch" && side in hit) {
        message(MessageKey.LOST_FOCUS, side)
        return false
    }
    if (failsNow(side, move, firstTurn)) {
        message(failureOf(move), side)
        return false
    }
    val blowsUp = move.id in BattleConfig.SELF_FAINTING || move.id == BattleConfig.MIND_BLOWN
    val damp = if (blowsUp) dampSide(side) else null
    if (damp != null) {
        announce(damp)
        message(MessageKey.FAILED, side)
        return false
    }
    if (!taken && move.id !in FORESEEN && !hopeless(side, move)) takeTypeOf(side, move)
    if (!taken && snatched(side, move)) return false
    if (move.id in FORESEEN) {
        return foresee(side, move)
    }
    if (isFieldMove(move)) {
        return useFieldMove(side, move).also { if (!it) message(MessageKey.FAILED, side) }
    }
    if (!taken && move.id in HAZARD_MOVES && givenBack(side, move)) return false
    if (move.id == CHILLY_RECEPTION) {
        return tellJoke(side).also { if (!it) message(MessageKey.FAILED, side) }
    }
    if (isSideMove(move)) {
        return useSideMove(side, move).also { if (!it) message(MessageKey.FAILED, side) }
    }
    if (move.id == PERISH_SONG) {
        return singPerish(side, move)
    }
    if (move.id == TEATIME) {
        return serveTea(side, move)
    }
    if (move.id in GARDENING) {
        return tendPlants(side, move)
    }
    if (move.id == CURSE && self) {
        return curseItself(side)
    }
    if (!self) {
        if (active(targetSide).fainted || conditions.stops(move, active(targetSide))) {
            message(MessageKey.FAILED, side)
            return false
        }
        armWith(side, move)
        val guarded = active(side).ability == "no-guard" || active(targetSide).ability == "no-guard" ||
            active(side).lockTurns > 0
        val reached = guarded || reaches(move, active(targetSide))
        val guard = if (reached) guardAgainst(targetSide, move) else null
        if (guard != null) {
            stoppedByGuard += side
            message(guard.held, targetSide)
            punish(guard, side, move.id)
            crash(side, move)
            return false
        }
        if (reached && !taken && givenBack(side, move)) return false
        if (reached && absorbed(side, move)) {
            crash(side, move)
            return false
        }
        if (reached && shakesOffPowder(move, active(targetSide))) {
            message(MessageKey.NO_EFFECT, targetSide)
            return false
        }
        if (reached && shieldsEyes(targetSide, move)) {
            return false
        }
        if (reached && !taken && seesThrough(targetSide, side)) {
            learn(side)
            message(MessageKey.NO_EFFECT, targetSide)
            return false
        }
        if (reached && unaffected(move, active(side), active(targetSide))) {
            message(MessageKey.NO_EFFECT, targetSide)
            return false
        }
        // Whoever is leaving cannot get away from a Pursuit
        val accuracy = if (chasing == side) {
            null
        } else {
            hitChance(move, active(side), active(targetSide), conditions, late = hasActed(targetSide))
        }
        // Knocking out at once is not a matter of aim
        if (!move.knocksOut) update(side) { it.copy(aiming = false) }
        if (!reached || (accuracy != null && !chance(accuracy))) {
            emit(Missed(side))
            // It is harder to hit than it should
            if (reached && hitChance(move, active(side), active(targetSide).unread(), conditions, late = hasActed(targetSide)) != accuracy) {
                learn(targetSide)
            }
            if (reached) insure(side, move)
            crash(side, move)
            return false
        }
    }
    if (!self && covered(side, move) && move.damageClass == "status") {
        message(MessageKey.FAILED, side)
        return false
    }
    return when {
        move.damageClass == "status" -> useStatusMove(side, targetSide, move)
        move.id == PRESENT && multiplierOf(move, active(side), active(targetSide)) != 0.0 ->
            unwrap()?.let { attack(side, move.copy(power = it)) } ?: healWithPresent(side, targetSide, move)
        else -> attack(side, move)
    }
}

/** Whether [move] has nobody to be used on, or the weather does not even let it begin */
private fun BattleTurn.hopeless(side: SideId, move: Move): Boolean {
    if (!move.aimed || targetsSelf(move, active(side))) return false
    val target = active(side.other)
    // Psychic Terrain only looks after its target
    return target.fainted || conditions.stops(move.copy(priority = 0), target)
}

/** Struggle is not in the Pokédex; nothing but Protect looks at it as a move */
private val STRUGGLING = Pokedex.move("tackle")

/** The same without a type, which is how the items that make a move stronger see it */
private val TYPELESS = STRUGGLING.copy(type = "none")

/** It has no type, cannot miss and costs a quarter of the HP */
private fun BattleTurn.struggle(side: SideId) {
    moved += side
    update(side) { it.copy(lastMove = BattleConfig.STRUGGLE) }
    leaveTrace(side, BattleConfig.STRUGGLE)
    // Being left without a Teleport to use is not running out of PP
    if (active(side).moves.all { it.pp == 0 }) message(MessageKey.NO_PP, side)
    emit(MoveUsed(side, BattleConfig.STRUGGLE))
    val user = active(side)
    if (outOfStruggle(active(side.other))) {
        emit(Missed(side))
        return
    }
    guardAgainst(side.other, STRUGGLING)?.let {
        stoppedByGuard += side
        message(it.held, side.other)
        punish(it, side, BattleConfig.STRUGGLE)
        return
    }
    val barrier = state.barrierAgainst(side, physical = true)
    val amount = damage(
        user,
        active(side.other),
        (BattleConfig.STRUGGLE_POWER * itemPower(side, TYPELESS)).toInt(),
        type = null,
        physical = true,
        roll = damageRoll(random),
        conditions = conditions,
        softened = barrier != null,
        byItem = itemHit(user, multiplier = 1.0),
    )
    barrier?.let { holds(it, side.other) }
    if (covered(side, STRUGGLING)) {
        val taken = hitSubstitute(side.other, amount)
        payStruggle(side)
        payOrb(side, taken)
        return
    }
    val dealt = land(side.other, endured(side, side.other, amount), physical = true)
    afterHit(side.other, Hit(side, BattleConfig.STRUGGLE, critical = false, type = null, physical = true))
    enrage(side.other)
    val blow = Blow(side, physical = true)
    answer(side.other, blow, Answer.EACH_HIT)
    dent(side.other, BattleConfig.STRUGGLE)
    stick(side.other, BattleConfig.STRUGGLE)
    flinch(side, TYPELESS, stopped = false, grace = if (user.ability == "serene-grace") 2 else 1, hits = 1)
    payStruggle(side)
    answer(side.other, blow, Answer.AFTER_MOVE)
    ringBell(side, dealt)
    payOrb(side, dealt)
}

private fun BattleTurn.payStruggle(side: SideId) {
    val part = maxOf(active(side).stats.hp * BattleConfig.STRUGGLE_RECOIL / 100, 1)
    hurt(side, part, DamageSource.RECOIL, direct = true)
}

/** What Endure, the Sturdy of one with all its HP, a Focus Sash or a Focus Band leaves of a hit that would knock it out */
private fun BattleTurn.endured(side: SideId, target: SideId, hit: Int): Int {
    val amount = braced(target, hit)
    val defender = active(target)
    if (defender.abilityAgainst(active(side)) != "sturdy" || defender.hp < defender.stats.hp || amount < defender.hp) {
        return clung(target, amount)
    }
    announce(target)
    message(MessageKey.ENDURED, target)
    return defender.hp - 1
}

private fun multiplierByType(move: Move, target: Combatant) = effectiveness(move.type, target.typesAgainst(move.type))

internal fun statusOf(move: Move): Status? =
    if (move.id in BattleConfig.BADLY_POISONING) Status.BAD_POISON else AILMENTS[move.effect.ailment]

/** False when it did nothing */
private fun BattleTurn.useStatusMove(side: SideId, targetSide: SideId, move: Move): Boolean {
    when (move.id) {
        BattleConfig.TRANSFORM -> return transform(side)
        BattleConfig.TELEPORT -> return teleport(side)
        "stockpile" -> if (!stockpiled(side)) return false
        in BattleConfig.DRIVING_OUT -> {
            if (staysPut(targetSide, active(side))) return false
            return driveOut(side).also { if (!it) message(MessageKey.FAILED, side) }
        }
        DEFOG -> return defog(side)
        INSTRUCT -> return instruct(side).also { if (!it) message(MessageKey.FAILED, side) }
        PARTING_SHOT -> return partingShot(side, targetSide) { changeStats(targetSide, move, side) }
        in FOE_EFFECT_MOVES -> return useFoeEffect(side, move)
        in SELF_MOVES -> return useOnItself(side, move)
        in COPY_MOVES -> return copyFrom(side, move)
        in ITEM_MOVES -> return useItemMove(side, move)
        in STAT_MOVES -> return useStatMove(side, move)
        in CURING_MOVES -> return useCuringMove(side, move)
        in NATURE_MOVES -> return useNatureMove(side, move)
        in HAUNTING_MOVES -> return useHauntingMove(side, move)
    }
    val effect = move.effect
    val status = statusOf(move)
    // Thunder Wave is an Electric move, so it does nothing to Ground types
    if (Pokedex.move(move.id).type == "electric" && targetSide != side && multiplierByType(move, active(targetSide)) == 0.0) {
        message(MessageKey.NO_EFFECT, targetSide)
        return false
    }
    var done = false
    if (effect.healing > 0) {
        done = heal(targetSide, healingOf(move, active(targetSide)))
    }
    if (effect.statChanges.isNotEmpty()) {
        changeStats(targetSide, move, side)
        done = true
    }
    var blocked = false
    if (status != null) {
        if (safeguarded(targetSide, status, side)) {
            holds(Barrier.SAFEGUARD, targetSide)
            blocked = true
        } else if (abilityBlocks(targetSide, status, side)) {
            announce(targetSide)
            message(MessageKey.NO_EFFECT, targetSide)
            blocked = true
        } else {
            done = inflict(targetSide, status, side) || done
        }
    }
    // Splash never does anything
    if (done) {
        leaveMark(side, move)
    } else if (!blocked) {
        message(MessageKey.FAILED, side)
    }
    return done
}

/** Those that recover more in the sun and less in any other weather but strong winds */
private val SUNLIT_HEALING = setOf("synthesis", "moonlight", "morning-sun")

private fun BattleTurn.healingOf(move: Move, target: Combatant): Int {
    val max = target.stats.hp
    val weather = conditions.over(target)
    return when {
        move.id == FLORAL_HEALING && conditions.terrain == Terrain.GRASSY -> max * 2 / 3
        // The only ones rounded up
        move.id == HEAL_PULSE || move.id == FLORAL_HEALING -> (max + 1) / 2
        move.id == SHORE_UP && weather == Weather.SANDSTORM -> max * 2 / 3
        move.id !in SUNLIT_HEALING || weather == null || weather == Weather.STRONG_WINDS ->
            max * move.effect.healing / 100
        weather.sunny -> max * 2 / 3
        else -> max / 4
    }
}

internal fun BattleTurn.changeStats(side: SideId, move: Move, from: SideId, secondary: Boolean = false) {
    // Growth raises twice as much in the sun
    val times = if (move.id == "growth" && conditions.over(active(side))?.sunny == true) 2 else 1
    val changes = move.effect.statChanges.map { change ->
        Stat.entries.first { it.id == change.stat } to change.change * times
    }
    boost(side, changes, from, secondary)
}

/** The hits of Population Bomb, which Loaded Dice leaves in between 4 and 10 without aiming each time */
private const val MOST_HITS = 10
private const val LOADED_SPARED = 7

private fun BattleTurn.hits(side: SideId, move: Move): Int {
    val min = move.effect.minHits ?: return 1
    val max = move.effect.maxHits ?: min
    if (active(side).ability == "skill-link") {
        return max
    }
    if (min == max) {
        return if (min == MOST_HITS && active(side).carries("loaded-dice")) min - random.nextInt(LOADED_SPARED) else min
    }
    // 2 and 3 hits 35 % of the time each, 4 and 5 hits 15 %
    val roll = random.nextInt(100)
    val rolled = when {
        roll < 35 -> 2
        roll < 70 -> 3
        roll < 85 -> 4
        else -> 5
    }
    return loadDice(side, rolled)
}

/** How effective [move] would be on who the target of [side] looks like, which with no Illusion is itself */
private fun BattleTurn.guessedMultiplier(side: SideId, move: Move): Double {
    val team = state.team(side.other)
    val target = team.current.guise?.let { team.current.lookingLike(team.members[it]) } ?: team.current
    return multiplierOf(move, active(side), target, conditions.weather)
}

/** False when the target is immune */
private fun BattleTurn.attack(side: SideId, move: Move): Boolean {
    val target = side.other
    val multiplier = multiplierOf(move, active(side), active(target), conditions.weather)
    if (multiplier != guessedMultiplier(side, move)) update(target) { it.copy(volatiles = it.volatiles + Volatile.SUSPECTED) }
    if (multiplier == 0.0) {
        if (active(side).ability == NORMALIZE && normalizes(move.id)) learn(side)
        if (savedByBalloon(move, active(side), active(target))) {
            activateItem(target, spent = false)
        } else {
            message(MessageKey.NO_EFFECT, target)
        }
        crash(side, move)
        return false
    }
    val fixed = if (move.id == PSYWAVE) {
        maxOf(active(side).pokemon.level * (50 + random.nextInt(101)) / 100, 1)
    } else {
        fixedDamage(move, active(side), active(target), struck[side])
    }
    val sheer = active(side).ability == "sheer-force" && MoveFlags.has(move.id, "secondary")
    // The moves of fixed damage are never super effective
    // Whoever gives itself up is already gone when the hit lands
    val attacker = side.takeUnless { move.id in BattleConfig.SELF_FAINTING || move.id == FINAL_GAMBIT }
    val blow = Blow(attacker, move.damageClass == "physical", if (fixed == null) multiplier else 1.0, sheer, move.type)
    val boost = if (fixed == null) spendOn(side, move) else 1.0
    if (move.id == POLTERGEIST) reveal(target)
    if (move.id == "feint") liftGuard(target)
    if (move.id in HYPERSPACE || move.id in VANISHING) liftGuard(target, MessageKey.GUARD_BROKEN)
    if (move.id in BattleConfig.SCREEN_BREAKING) breakScreens(target)
    if (move.id == SPECTRAL_THIEF) stealStages(side)
    val landed = if (fixed != null && covered(side, move)) {
        val taken = hitSubstitute(target, fixed)
        if (move.knocksOut) message(MessageKey.OHKO, target)
        Landed(0, emptyList(), taken)
    } else if (fixed != null) {
        val dealt = land(target, endured(side, target, fixed), move.damageClass == "physical")
        if (move.knocksOut && active(target).fainted) message(MessageKey.OHKO, target)
        enrage(target)
        Landed(dealt, listOf(false))
    } else {
        strike(side, move, blow, boost).also {
            if (multiplier != 1.0) emit(Effectiveness(target, multiplier))
        }
    }
    handleItems(side, move, landed.direct)
    if (landed.direct) {
        answer(target, blow, Answer.EACH_HIT)
        if (attacker != null) dent(target, move.id)
        answer(target, blow, Answer.LAST_HIT)
    }
    afterDamage(side, move, landed, blow, spentGem = boost != 1.0)
    if (move.id in RETREATING) retreat(side)
    return true
}

/**
 * The HP a move took and, for each of its hits, whether it was critical. Those a Substitute has taken
 * are only counted in [absorbed], the HP it has lost
 */
private data class Landed(val dealt: Int, val criticals: List<Boolean>, val absorbed: Int = 0) {
    /** Some hit has got to the target itself */
    val direct: Boolean get() = criticals.isNotEmpty()
    val total: Int get() = dealt + absorbed
}

/** Every hit of a move with power, which an item spent on it may [boost] */
private fun BattleTurn.strike(side: SideId, move: Move, blow: Blow, boost: Double): Landed {
    val target = side.other
    val multiplier = blow.multiplier
    val rate = move.effect.critRate + (if (active(side).focused) FOCUS_ENERGY_RATE else 0) +
        (active(side).itemRules?.critRate ?: 0) + (active(side).rules?.critRate ?: 0)
    val odds = BattleConfig.CRITICAL_ODDS[minOf(rate, BattleConfig.CRITICAL_ODDS.lastIndex)]
    val certain = move.id in BattleConfig.ALWAYS_CRITICAL || active(side).laserTurns > 0
    val powers = powersOf(side, move, boost) { hits(side, move) }
    val physical = move.damageClass == "physical"
    var dealt = 0
    var absorbed = 0
    val criticals = mutableListOf<Boolean>()
    var held = false
    var left = powers.size
    val armor = active(target).abilityAgainst(active(side))
    val armored = armor == "battle-armor" || armor == "shell-armor" ||
        Barrier.LUCKY_CHANT in state.side(target).barriers
    while (left-- > 0 && !active(target).fainted && !active(side).fainted) {
        val power = powers[powers.size - left - 1]
        val critical = !armored && (random.nextInt(odds) == 0 || certain)
        val barrier = state.barrierAgainst(side, physical, critical)
        if (barrier != null && !held) {
            held = true
            holds(barrier, target)
        }
        val covered = covered(side, move)
        val strike = Strike(active(side), active(target), move.type, physical, multiplier, conditions.weather)
        val softened = if (covered) 1.0 else softenedByItem(target, strike)
        val byItem = softened * insistence(active(side)) * itemHit(active(side), multiplier)
        val roll = damageRoll(random)
        fun between(attacker: Combatant, defender: Combatant) = damage(
            attacker,
            defender,
            power,
            move.type,
            physical,
            critical,
            roll,
            conditions,
            multiplier,
            hitsDefense = physical || move.id in BattleConfig.HITS_DEFENSE,
            softened = barrier != null,
            byItem = byItem,
            move = move.id,
        )
        val amount = between(active(side), active(target))
        // It hurts more, or less, than it should
        if (between(active(side).unread(), active(target)) != amount) learn(side)
        if (between(active(side), active(target).unread()) != amount) learn(target)
        if (critical && (active(side).rules?.critRate ?: 0) > 0) learn(side)
        if (covered) {
            absorbed += hitSubstitute(target, amount)
            if (critical) emit(Critical(target))
            if (left > 0 && !aimsAgain(side, move)) left = 0
            continue
        }
        val limit = if (move.id in BattleConfig.SPARING) active(target).hp - 1 else amount
        dealt += land(target, endured(side, target, minOf(amount, limit)), physical)
        if (critical) emit(Critical(target))
        criticals += critical
        enrage(target)
        if (left > 0 && !active(target).fainted && !aimsAgain(side, move)) left = 0
        // What answers to the last one waits until the whole move has been told
        if (left > 0 && !active(target).fainted) {
            answer(target, blow, Answer.EACH_HIT)
            dent(target, move.id)
        }
    }
    return Landed(dealt, criticals, absorbed)
}

private fun BattleTurn.afterDamage(side: SideId, move: Move, landed: Landed, blow: Blow, spentGem: Boolean) {
    val target = side.other
    val direct = landed.direct
    val effect = move.effect
    landed.criticals.forEach { afterHit(target, Hit(side, move.id, it, move.type, blow.physical)) }
    if (direct) {
        stick(target, move.id)
        seizeItem(side, move, spentGem)
    }
    if (direct && move.type == "fire" && active(target).status == Status.FREEZE && !active(target).fainted) {
        cure(target)
    }
    recoil(side, move, landed.total)
    val user = active(side)
    val sheer = blow.sheer
    // Behind a Substitute nothing else gets to it either
    val dust = !direct || active(target).shrugsOff(user)
    val grace = if (user.ability == "serene-grace") 2 else 1
    val raises = effect.category == "damage-raise"
    if (effect.statChanges.isNotEmpty() && !sheer && (raises || !dust) &&
        chance(if (effect.statChance == 0) 100 else effect.statChance * grace)
    ) {
        changeStats(if (raises) side else target, move, side, secondary = true)
    }
    val status = statusOf(move)
    if (status != null && !sheer && !dust && effect.ailmentChance > 0 && chance(effect.ailmentChance * grace)) {
        inflict(target, status, side)
    }
    if (direct && MoveFlags.has(move.id, "thaws") && active(target).status == Status.FREEZE && !active(target).fainted) {
        cure(target)
    }
    if (direct) flinch(side, move, sheer || dust, grace, landed.criticals.size)
    // Whoever is dragged out has had the time to eat
    val drags = direct && move.id in THROWING_OUT
    if (!drags) specialEffect(side, move, landed.total, direct)
    val dragged = drags && !active(target).staysPut(user) && state.team(target).bench.isNotEmpty()
    if (direct) answer(target, blow.copy(drags = dragged), Answer.AFTER_MOVE)
    if (direct && !sheer && !dragged) {
        pickPocket(target, move)
        blendIn(target, move.type)
    }
    if (!sheer) {
        ringBell(side, landed.dealt)
        // Whoever gives itself up is already gone
        if (blow.attacker != null) payOrb(side, landed.total)
    }
    if (drags) {
        eatBerries()
        specialEffect(side, move, landed.total)
    }
}

/** What a hit gives back to its user, or takes from it */
private fun BattleTurn.recoil(side: SideId, move: Move, dealt: Int) {
    if (move.id in BattleConfig.COSTLY) {
        // Only the cost of Chloroblast is a recoil
        val spared = move.id == BattleConfig.CHLOROBLAST && (dealt == 0 || active(side).ability == "rock-head")
        if (!spared) giveHalf(side)
        return
    }
    val drain = move.effect.drain
    val recoil = BattleConfig.EXTRA_RECOIL[move.id] ?: -drain
    if (drain > 0) {
        val amount = fed(side, maxOf(dealt * drain / 100, 1))
        if (active(side.other).ability == "liquid-ooze") {
            announce(side.other)
            hurt(side, amount, DamageSource.ABILITY)
        } else {
            heal(side, amount)
        }
    } else if (recoil > 0 && active(side).ability != "rock-head") {
        hurt(side, maxOf(dealt * recoil / 100, 1), DamageSource.RECOIL)
    }
}

/** Stench, or an item, add their own to the moves that have none */
private fun BattleTurn.flinch(side: SideId, move: Move, stopped: Boolean, grace: Int, hits: Int) {
    val target = side.other
    val defender = active(target).abilityAgainst(active(side))
    val stench = active(side).ability == "stench" && move.effect.flinchChance == 0 &&
        !active(target).shrugsOff(active(side))
    val odds = when {
        stench -> BattleConfig.STENCH_CHANCE
        stopped -> 0
        else -> move.effect.flinchChance * grace
    }
    val shaken = startled(side, move, hits, grace) || (odds > 0 && chance(odds))
    if (shaken && defender != "inner-focus") {
        flinched += target
    }
}
