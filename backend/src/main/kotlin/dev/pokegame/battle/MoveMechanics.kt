package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Effectiveness
import dev.pokegame.battle.BattleEvent.Transformed
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

/** The PP of each move copied by Transform */
private const val TRANSFORMED_PP = 5
private const val FELL_STINGER_STAGES = 3
private const val FUTURE_SIGHT_TURNS = 3
private const val MAX_RAGE_HITS = 6
private const val MAX_ECHO_POWER = 200

/** Grassy Terrain softens them against those it reaches */
private val GROUND_SHAKING = setOf("earthquake", "bulldoze", "magnitude")

/** Whether [move] can never work as things are, which the AI also counts on */
internal fun cannotWork(move: Move, user: Combatant, target: Combatant, firstTurn: Boolean = !user.acted): Boolean =
    when (move.id) {
        in OPENING -> !firstTurn
        "dream-eater" -> target.status != Status.SLEEP
        "snore", SLEEP_TALK -> user.status != Status.SLEEP
        "spit-up", "swallow" -> user.stockpile == 0
        // It needs every other move used since it came out
        "last-resort" -> user.moves.size < 2 || user.moves.any { it.id != move.id && it.id !in user.usedMoves }
        else -> forbidden(move, user) || lacksItem(move, user, target)
    }

/**
 * [cannotWork], and also Sucker Punch unless the target is about to attack and Counter and Mirror
 * Coat without a hit of their class to give back, or when they were not chosen themselves
 */
internal fun BattleTurn.failsNow(side: SideId, move: Move, firstTurn: Boolean): Boolean {
    if (move.id in PARRYING_MOVES) {
        // It has to be waiting for the hit since the turn began, which one called by another move is not
        val waiting = actions[side] == Action.UseMove(move.id)
        return !waiting || struck[side]?.physical != (move.id == COUNTER)
    }
    if (move.id != "sucker-punch") {
        return mistimed(side, move) || cannotWork(move, active(side), active(side.other), firstTurn)
    }
    val other = side.other
    val action = actions[other] as? Action.UseMove ?: return true
    // One that has lost its turn, whatever the reason, is not about to attack either
    if (other in moved || other in done || other in dragged || active(other).lock?.kind == LockKind.RECHARGE) return true
    return action.move != BattleConfig.STRUGGLE &&
        Pokedex.move(action.move).damageClass == "status"
}

/** The type chart, with the exceptions of Freeze-Dry and of a Flying type brought down */
internal fun multiplierOf(move: Move, user: Combatant, target: Combatant, weather: Weather? = null): Double {
    if (target.shotDown(move)) return 1.0
    if (move.type == "ground" && move.id != THOUSAND_ARROWS && (target.floating || target.ballooned)) return 0.0
    // An Iron Ball alone makes any Flying type take them as if it had no weakness nor resistance
    if (move.type == "ground" && target.carries(IRON_BALL) && "flying" in target.types && !target.pulledDown) return 1.0
    val grounded = move.type == "ground" && target.broughtDown
    val types = when {
        grounded -> target.types.filter { it != "flying" }
        // Not even a Fairy type is out of its reach
        move.id == NIHIL_LIGHT -> target.types.filter { it != "fairy" }
        else -> target.typesAgainst(move.type)
    }
    val single = windswept(move.type, types, typeMultiplier(move.type, user, types), weather)
    // It counts as two types at once
    val multiplier = if (move.id == FLYING_PRESS) single * effectiveness("flying", types) else single
    // The tar burns, even if its holder resists fire
    val burning = if (move.type == "fire" && Volatile.TARRED in target.volatiles) multiplier * 2 else multiplier
    // It is super effective against Water, which resists the rest of Ice
    return if (move.id == "freeze-dry" && "water" in types) burning * 4 else burning
}

/**
 * The power of [move] as things are, for those that do not always have the same. [boost] is that of
 * an item spent on it
 */
internal fun BattleTurn.powerOf(side: SideId, move: Move, boost: Double = 1.0): Int {
    val user = active(side)
    val target = active(side.other)
    val speeds = state.speedOf(side) to state.speedOf(side.other)
    val power = move.power ?: checkNotNull(variedPower(move, user, target, speeds.first, speeds.second))
    fun doubled(condition: Boolean) = if (condition) power * 2 else power
    val base = when (move.id) {
        "hex" -> doubled(target.status != null)
        "venoshock" -> doubled(target.status == Status.POISON || target.status == Status.BAD_POISON)
        "brine" -> doubled(target.hp * 2 <= target.stats.hp)
        "payback" -> doubled(side.other in moved)
        // Not against one that has come out after the hit
        "revenge", "avalanche" -> doubled(side in hit && side.other !in arrived)
        "assurance" -> doubled(side.other in damaged)
        "retaliate" -> doubled(state.faintTurns[side] == state.turn - 1)
        "stomping-tantrum" -> doubled(user.lastFailed)
        "stored-power" -> power * (1 + user.stages.values.filter { it > 0 }.sum())
        "rage-fist" -> power * (1 + minOf(user.timesHit, MAX_RAGE_HITS))
        "echoed-voice" -> echoedPower(power)
        "fury-cutter" -> power shl minOf(user.furyCutter, 2)
        in AHEAD -> doubled(side.other in arrived || !hasActed(side.other))
        PURSUIT -> doubled(chasing == side)
        "lash-out" -> doubled(Volatile.LOWERED in user.volatiles)
        in FUSIONS -> doubled(state.fused?.let { it.turn == state.turn && it.move != move.id } == true)
        in BattleConfig.ROLLING -> {
            val landed = user.lock?.let { BattleConfig.ROLLOUT_TURNS - it.turns } ?: 0
            (power shl landed) * if (Volatile.CURLED in user.volatiles) 2 else 1
        }
        "acrobatics", "knock-off" -> armedPower(move, power, user, target)
        in BattleConfig.STOMPING -> doubled(Volatile.MINIMIZED in target.volatiles)
        else -> if (hidden(target) && move.id in BattleConfig.HARDER_ON_HIDDEN && reaches(move, target)) {
            power * 2
        } else {
            changedPower(move, power, user, target, conditions, state.team(side))
        }
    }
    val charged = if (move.type == "electric" && Volatile.CHARGED in user.volatiles) base * 2 else base
    val hastened = if (Volatile.HASTENED in user.volatiles) charged * 3 / 2 else charged
    val ability = user.rules?.power?.invoke(this, side, move, hastened) ?: 1.0
    return (hastened * ability * itemPower(side, move) * boost * fieldPower(move, user, target)).toInt()
}

/** Solar Beam and Solar Blade lose half their power in any weather that hides the sun */
private fun BattleTurn.fieldPower(move: Move, user: Combatant, target: Combatant): Double {
    val weather = conditions.over(user)
    val dimmed = move.id in SUNLIT && weather != null && !weather.sunny && weather != Weather.STRONG_WINDS
    val softened = conditions.terrain == Terrain.GRASSY && move.id in GROUND_SHAKING && target.grounded
    return (if (dimmed) 0.5 else 1.0) * (if (softened) 0.5 else 1.0)
}

/** It grows each turn in a row somebody uses it */
private fun BattleTurn.echoedPower(power: Int): Int {
    val echo = when (state.echoTurn) {
        state.turn -> state.echo
        state.turn - 1 -> state.echo + 1
        else -> 0
    }
    state = state.copy(echo = echo, echoTurn = state.turn)
    return minOf(power * (echo + 1), MAX_ECHO_POWER)
}

/** It could not move, so whatever it was doing is over */
internal fun BattleTurn.interrupt(side: SideId) {
    val hiding = active(side).takeUnless { it.aloft }?.let(::hidingMove)
    if (hiding == SKY_DROP) letFall(side.other)
    if (hiding != null) message(returnOf(hiding), side)
    update(side) { it.copy(lock = null, bide = 0, furyCutter = 0, lastFailed = true) }
    countInsistence(side, worked = false)
}

/** What follows any move, whether it worked or not */
internal fun BattleTurn.afterMove(side: SideId, move: Move, worked: Boolean, lock: Lock?) {
    // The rival that used it has already left, and nothing of it goes to the one coming in
    if (worked && (move.id == BattleConfig.TELEPORT || move.id == BattleConfig.BATON_PASS)) return
    countInsistence(side, worked)
    if (worked) sprayThroat(side, move)
    val spendsCharge = move.type == "electric" && move.damageClass != "status"
    if (move.id == "spit-up") spendStockpile(side)
    update(side) {
        it.copy(
            usedMoves = it.usedMoves + move.id,
            bide = if (move.id == BIDE) 0 else it.bide,
            lastFailed = !worked && side !in stoppedByGuard,
            furyCutter = if (worked && move.id == "fury-cutter") it.furyCutter + 1 else 0,
            volatiles = if (spendsCharge) it.volatiles - Volatile.CHARGED else it.volatiles,
        )
    }
    if (move.id in BattleConfig.SELF_FAINTING && dampSide(side) == null) faintFrom(side, move)
    if (worked && move.id in FUSIONS) state = state.copy(fused = Fused(move.id, state.turn))
    if (worked && move.id in BattleConfig.RECHARGING) {
        update(side) { it.copy(lock = Lock(LockKind.RECHARGE, move.id)) }
    }
    when (move.id) {
        in BattleConfig.RAMPAGES -> goOn(side, LockKind.RAMPAGE, move.id, worked, lock) { 2 + random.nextInt(2) }
        BattleConfig.UPROAR -> goOn(side, LockKind.UPROAR, move.id, worked, lock) { BattleConfig.UPROAR_TURNS }
        in BattleConfig.ROLLING -> goOn(side, LockKind.ROLLOUT, move.id, worked, lock) { BattleConfig.ROLLOUT_TURNS }
    }
}

/** Starts or carries on a move that repeats itself; one that fails stops it */
private fun BattleTurn.goOn(side: SideId, kind: LockKind, move: String, worked: Boolean, lock: Lock?, turns: () -> Int) {
    if (!worked || active(side).fainted) {
        update(side) { it.copy(lock = null) }
        return
    }
    val left = (lock?.turns ?: turns()) - 1
    update(side) { it.copy(lock = if (left > 0) Lock(kind, move, left) else null) }
    if (kind == LockKind.UPROAR && lock == null) {
        SideId.entries.filter { active(it).status == Status.SLEEP }.forEach(::cure)
    }
    if (kind == LockKind.RAMPAGE && left == 0) {
        inflict(side, Status.CONFUSION, from = side)
    }
}

/** The user of a jump kick that does not hit hurts itself, and that of what costs it HP pays all the same */
internal fun BattleTurn.crash(side: SideId, move: Move) {
    if (move.id in BattleConfig.COSTLY && move.id != BattleConfig.CHLOROBLAST) giveHalf(side)
    if (move.id in BattleConfig.CRASHING) {
        hurt(side, maxOf(active(side).stats.hp / 2, 1), DamageSource.CRASH)
    }
}

/** Half its maximum HP, rounded up */
internal fun BattleTurn.giveHalf(side: SideId) = hurt(side, (active(side).stats.hp + 1) / 2, DamageSource.RECOIL)

/** Turns [side] into the Pokémon in front, except for its HP, level and name */
internal fun BattleTurn.transform(side: SideId): Boolean {
    val user = active(side)
    val target = active(side.other)
    // Not even an Infiltrator sees who is behind a Substitute, and nobody turns into who is not there
    if (user.transformed != null || target.transformed != null || target.substitute > 0 || user.guise != null || target.guise != null) {
        message(MessageKey.FAILED, side)
        return false
    }
    val into = Transformation(
        target.pokemon.pokemonId,
        target.pokemon.shiny,
        target.baseAbility,
        user.moves,
        user.ownStats,
        target.form,
    )
    update(side) {
        it.copy(
            transformed = into,
            stats = target.stats.copy(hp = it.stats.hp),
            stages = target.stages,
            naturalStats = null,
            form = null,
            formless = null,
            slowTurns = 0,
            typeOverride = target.typeOverride,
            addedType = target.addedType,
            shed = target.shed,
            focused = target.focused,
            laserTurns = target.laserTurns,
            moves = target.moves.map { move ->
                val pp = minOf(move.maxPp, TRANSFORMED_PP)
                BattleMove(move.id, pp, pp)
            },
            usedMoves = emptySet(),
            abilityOverride = null,
        )
    }
    // Whoever it has turned into knows its own ability
    learn(side, into.ability)
    emit(Transformed(side, into.pokemonId, into.shiny, into.form?.sprite))
    settleWeather()
    // The copied ability goes off as if it had just come out
    if (active(side).ability != "imposter") runEntry(side)
    return true
}

/** Whoever plays [side] then chooses who comes out; the AI does it at once */
internal fun BattleTurn.teleport(side: SideId): Boolean {
    if (state.team(side).bench.isEmpty()) {
        message(MessageKey.FAILED, side)
        return false
    }
    when {
        // The turn goes on, as the other side may be about to Teleport too
        state.rules.versus -> state = state.copy(replacing = state.replacing + side)
        side == SideId.PLAYER -> state = state.copy(phase = Phase.REPLACING)
        else -> switchTo(side, BattleAi.replacement(state))
    }
    return true
}

/** False when it cannot store any more power */
internal fun BattleTurn.stockpiled(side: SideId): Boolean {
    if (active(side).stockpile >= BattleConfig.STOCKPILE_LIMIT) {
        message(MessageKey.FAILED, side)
        return false
    }
    update(side) { user ->
        val raised = listOf(Stat.DEFENSE, Stat.SPECIAL_DEFENSE).filter(user::canRaise)
        val raises = user.stockpileRaises + raised.associateWith { (user.stockpileRaises[it] ?: 0) + 1 }
        user.copy(stockpile = user.stockpile + 1, stockpileRaises = raises)
    }
    return true
}

/** What the status moves that matter later leave on the user */
internal fun BattleTurn.leaveMark(side: SideId, move: Move) {
    val mark = when (move.id) {
        "minimize" -> Volatile.MINIMIZED
        "defense-curl" -> Volatile.CURLED
        "charge" -> Volatile.CHARGED
        "roost" -> Volatile.ROOSTING
        else -> return
    }
    update(side) { it.copy(volatiles = it.volatiles + mark) }
    if (mark == Volatile.CHARGED) message(MessageKey.CHARGED, side)
}

/**
 * What some damaging moves do besides what PokeAPI says of them. When the hit has not been [direct],
 * as a Substitute has taken it, only what is not for the target
 */
internal fun BattleTurn.specialEffect(side: SideId, move: Move, dealt: Int, direct: Boolean = true) {
    if (!direct && !worksOnSubstitute(move)) return
    val target = side.other
    val user = active(side)
    // Sheer Force gives up the additional effects, and Shield Dust and Covert Cloak stop them
    val additional = user.ability != "sheer-force" && !active(target).shrugsOff(user)
    val grace = if (user.ability == "serene-grace") 2 else 1
    when (move.id) {
        in BattleConfig.TRAPPING -> trap(target)
        // Sheer Force gives it up along with the Speed
        in BattleConfig.TRAP_REMOVERS -> if (!user.fainted && user.ability != "sheer-force") {
            if (user.trapTurns > 0) {
                free(side)
                message(MessageKey.FREED_BY_SPIN, side)
            }
            shakeSeeds(side)
            sweepHazards(side)
        }
        "axe-kick" -> if (additional && chance(BattleConfig.AXE_KICK_CONFUSION * grace)) {
            inflict(target, Status.CONFUSION)
        }
        "tri-attack" -> if (additional && chance(move.effect.ailmentChance * grace)) {
            inflict(target, listOf(Status.BURN, Status.PARALYSIS, Status.FREEZE)[random.nextInt(3)])
        }
        "clear-smog" -> if (!active(target).fainted && active(target).stages.isNotEmpty()) {
            update(target) { it.copy(stages = emptyMap()) }
            message(MessageKey.STATS_CLEARED, target)
        }
        "fell-stinger" -> if (active(target).fainted) raiseAttack(side)
        FINAL_GAMBIT -> faintFrom(side, move)
        "smack-down", THOUSAND_ARROWS -> if (!active(target).fainted && active(target).fallsTo(move)) {
            bringDown(target)
            update(target) { it.copy(volatiles = it.volatiles + Volatile.GROUNDED, levitating = 0, lifted = 0) }
            message(MessageKey.GROUNDED, target)
        }
        in THROWING_OUT -> dragOut(target)
        "smelling-salts" -> if (active(target).status == Status.PARALYSIS && !active(target).fainted) cure(target)
        "wake-up-slap" -> if (active(target).status == Status.SLEEP && !active(target).fainted) cure(target)
        BURN_UP -> burnOut(side)
        RAGE -> if (!user.fainted) update(side) { it.copy(volatiles = it.volatiles + Volatile.RAGING) }
        "pay-day" -> if (state.rules.versus) {
            if (dealt > 0) message(MessageKey.COINS, side)
        } else if (side == SideId.PLAYER && dealt > 0) {
            state = state.copy(coins = state.coins + BattleConfig.PAY_DAY_COINS * active(side).pokemon.level)
            message(MessageKey.COINS, side)
        }
        else -> leaveEffect(side, move, additional)
    }
}

/** Whether [move] brings it down to the ground, which Thousand Arrows also does to those that levitate */
private fun Combatant.fallsTo(move: Move): Boolean = flyingUp || (!carries(IRON_BALL) &&
    ("flying" in types || levitating > 0 || lifted > 0 || (move.id == THOUSAND_ARROWS && ability == "levitate" && !pulledDown)))

private fun BattleTurn.trap(side: SideId) {
    if (active(side).fainted || active(side).trapTurns > 0) return
    val turns = trapCount(side.other)
    val tight = active(side.other).tightens
    update(side) { it.copy(trapTurns = turns, tightlyTrapped = tight) }
    message(MessageKey.TRAPPED, side)
}

private fun BattleTurn.raiseAttack(side: SideId) = boost(side, listOf(Stat.ATTACK to FELL_STINGER_STAGES), side)

/** Another one, at random, takes the place of the Pokémon of [side] because of what [by] does */
internal fun BattleTurn.dragOut(side: SideId, by: Combatant = active(side.other)) {
    val bench = state.team(side).bench
    if (active(side).fainted || bench.isEmpty() || staysPut(side, by)) return
    dragged += side
    switchTo(side, bench[random.nextInt(bench.size)], MessageKey.DRAGGED_OUT)
}

/** Leaves a Future Sight, or a Doom Desire, that strikes the other side two turns later */
internal fun BattleTurn.foresee(side: SideId, move: Move): Boolean {
    if (side.other in state.futures) {
        message(MessageKey.FAILED, side)
        return false
    }
    val future = FutureSight(FUTURE_SIGHT_TURNS, state.team(side).active, move.id)
    state = state.copy(futures = state.futures + (side.other to future))
    message(if (move.id == DOOM_DESIRE) MessageKey.DOOM_DESIRE_USED else MessageKey.FUTURE_SIGHT_USED, side)
    return true
}

/** At the end of a turn, the Future Sight on its way to [side] gets closer or strikes */
internal fun BattleTurn.futureSight(side: SideId) {
    val future = state.futures[side] ?: return
    if (future.turns > 1) {
        state = state.copy(futures = state.futures + (side to future.copy(turns = future.turns - 1)))
        return
    }
    state = state.copy(futures = state.futures - side)
    val target = active(side)
    if (target.fainted) return
    val move = Pokedex.move(future.move)
    message(if (move.id == DOOM_DESIRE) MessageKey.DOOM_DESIRE_HIT else MessageKey.FUTURE_SIGHT_HIT, side)
    val multiplier = effectiveness(move.type, target.typesAgainst(move.type))
    if (multiplier <= 1 && target.ability == WONDER_GUARD) {
        announce(side)
        message(MessageKey.NO_EFFECT, side)
        return
    }
    if (multiplier == 0.0) {
        message(MessageKey.NO_EFFECT, side)
        return
    }
    val seer = side.other.takeIf { state.team(it).active == future.user }
    // The item of who foresaw it only counts while it is out, and none is spent on it
    val user = state.team(side.other).members[future.user].let { if (seer == null) it.copy(heldItem = null) else it }
    val boost = seer?.let { itemPower(it, move) } ?: 1.0
    val power = (checkNotNull(move.power) * boost).toInt()
    val barrier = state.barrierAgainst(side.other, physical = false)
    val covered = behindSubstitute(move, user, target)
    val softened = if (covered) {
        1.0
    } else {
        softenedByItem(side, Strike(user, target, move.type, false, multiplier, conditions.weather))
    }
    val byItem = softened * itemHit(user, multiplier)
    val amount = damage(
        user,
        target,
        power,
        move.type,
        false,
        roll = damageRoll(random),
        conditions = conditions,
        softened = barrier != null,
        byItem = byItem,
    )
    barrier?.let { holds(it, side) }
    if (covered) {
        val taken = hitSubstitute(side, amount)
        if (multiplier != 1.0) emit(Effectiveness(side, multiplier))
        seer?.let { payOrb(it, taken) }
        return
    }
    // It is no longer the move of anybody, so Destiny Bond takes nobody along
    if (amount >= target.hp) update(side) { it.copy(bonded = false, volatiles = it.volatiles - Volatile.GRUDGING) }
    val dealt = hurt(side, clung(side, braced(side, amount)), DamageSource.MOVE)
    if (multiplier != 1.0) emit(Effectiveness(side, multiplier))
    if (active(side).ability == ILLUSION) unmask(side)
    val blow = Blow(seer, physical = false, multiplier, type = move.type, foreseen = true)
    Answer.entries.forEach { answer(side, blow, it) }
    blendIn(side, move.type)
    seer?.let { payOrb(it, dealt) }
}

/** A trapped Pokémon loses HP at the end of each turn until it gets free */
internal fun BattleTurn.trapDamage(side: SideId) {
    val target = active(side)
    if (target.fainted || target.trapTurns == 0) return
    update(side) { it.copy(trapTurns = it.trapTurns - 1) }
    if (active(side).trapTurns == 0) {
        message(MessageKey.TRAP_ENDED, side)
    } else {
        hurt(side, maxOf(target.stats.hp / target.trapPart, 1), DamageSource.TRAP)
    }
}
