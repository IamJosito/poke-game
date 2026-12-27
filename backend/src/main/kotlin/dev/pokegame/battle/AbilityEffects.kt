package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

private const val CHARM_CHANCE = 30
private const val CURSE_CHANCE = 30
private const val POISON_TOUCH_CHANCE = 30
private const val RAIN_DISH_HEAL = 16
private const val DRY_SKIN_PART = 8
private const val SOLAR_POWER_PART = 8

/** Turns a move stays disabled, counting the end of the one it is disabled in */
private const val DISABLED_TURNS = 5

internal fun moveOf(id: String): Move = Pokedex.move(id)

/** Tells that the ability of the active Pokémon of [side] goes off */
internal fun BattleTurn.announce(side: SideId) {
    val holder = active(side)
    learn(side)
    emit(BattleEvent.Ability(side, seenSpecies(side), holder.ability))
}

/** The other side gets to know that the active Pokémon of [side] has, or had, [ability] */
internal fun BattleTurn.learn(side: SideId, ability: String = active(side).ability) {
    if (ability == NO_ABILITY || ability in active(side).seenAbilities) return
    update(side) { it.copy(seenAbilities = it.seenAbilities + ability) }
}

/** As it would be without its ability, which is how it looks to who has not seen it yet */
internal fun Combatant.unread(): Combatant = copy(abilityOverride = NO_ABILITY)

/** The entry abilities of both sides at the start, the gas first and then the faster one */
internal fun BattleTurn.enterAll() {
    val order = bySpeed().sortedByDescending { active(it).ability == "neutralizing-gas" }
    order.forEach(::runEntry)
    order.forEach(::announceTrap)
    settleForms()
}

/** What happens once the Pokémon of [side] has come out */
internal fun BattleTurn.sentOut(side: SideId) {
    val other = side.other
    if (!active(other).fainted && active(other).ability == "neutralizing-gas" &&
        active(side).baseAbility != "neutralizing-gas" && !shieldsAbility(side)
    ) {
        update(side) { it.copy(suppressed = true) }
    }
    grantWish(side)
    grantMoon(side)
    stepOnHazards(side)
    runEntry(side)
    enterRoom(side)
    if (active(other).entryPending) runEntry(other)
    announceTrap(side)
    announceTrap(other)
    settleForms()
}

/** The entry ability of [side], which may have been waiting for somebody to be in front */
internal fun BattleTurn.runEntry(side: SideId) {
    val holder = active(side)
    if (holder.fainted) return
    val rules = holder.rules
    val waits = rules?.needsFoe == true && active(side.other).fainted
    update(side) { it.copy(entryPending = waits) }
    if (!waits) rules?.entry?.invoke(this, side)
}

private fun BattleTurn.announceTrap(side: SideId) {
    if (!active(side).fainted && !active(side.other).fainted && state.trappedByAbility(side.other)) {
        announce(side)
        message(MessageKey.TRAPPED, side.other)
    }
}

/** What happens as the Pokémon of [side] leaves or faints */
internal fun BattleTurn.leaving(side: SideId) {
    val holder = active(side)
    val other = side.other
    if (!holder.fainted) {
        if (holder.ability == "natural-cure" && holder.status != null) {
            announce(side)
            cure(side)
        }
        if (holder.ability == "regenerator") {
            // Nobody sees it leave, so it is not told
            update(side) { it.copy(hp = minOf(it.stats.hp, it.hp + it.stats.hp / 3)) }
        }
    }
    settleWeather(leaving = side)
    if (holder.ability == "neutralizing-gas" && active(other).suppressed) {
        update(other) { it.copy(suppressed = false, entryPending = true) }
        message(MessageKey.GAS_ENDED, side)
    }
}

internal fun BattleTurn.releaseGas(side: SideId) {
    announce(side)
    message(MessageKey.NEUTRALIZING_GAS, side)
    val other = side.other
    if (active(other).baseAbility != "neutralizing-gas" && !shieldsAbility(other)) {
        update(other) { it.copy(suppressed = true, entryPending = false, slowTurns = 0) }
        settleWeather()
        unmask(other)
    }
}

/** The sides whose ability does something at the end of the turn. The speed is only looked at when both have one */
internal fun BattleTurn.abilityTurnEnds(): List<SideId> {
    val sides = SideId.entries.filter { !active(it).fainted && active(it).rules?.turnEnd != null }
    return if (sides.size == 2) bySpeed() else sides
}

/** Moody raises one stat a lot and lowers another one a bit, neither accuracy nor evasion */
internal fun BattleTurn.swing(side: SideId) {
    val stats = Stat.entries - Stat.ACCURACY - Stat.EVASION
    fun any(of: List<Stat>) = if (of.isEmpty()) null else of[random.nextInt(of.size)]
    val up = any(stats.filter { active(side).canChange(it, 1) })
    val down = any(stats.filter { it != up && active(side).canChange(it, -1) })
    announce(side)
    boost(side, listOfNotNull(up?.let { it to 2 }, down?.let { it to -1 }), side)
}

/** What the abilities that live off the weather do at the end of a turn */
internal fun BattleTurn.weatherAbility(side: SideId, weather: Weather) {
    val holder = active(side)
    if (holder.fainted) return
    val max = holder.stats.hp
    fun recover(amount: Int) {
        if (active(side).hp == max || active(side).healBlock > 0) return
        announce(side)
        heal(side, maxOf(amount, 1))
    }
    fun suffer(amount: Int) {
        announce(side)
        hurt(side, maxOf(amount, 1), DamageSource.ABILITY)
    }
    when (holder.ability) {
        "rain-dish" -> if (weather.rainy) recover(max / RAIN_DISH_HEAL)
        "ice-body" -> if (weather.frosty) recover(max / RAIN_DISH_HEAL)
        "dry-skin" -> if (weather.rainy) {
            recover(max / DRY_SKIN_PART)
        } else if (weather.sunny) {
            suffer(max / DRY_SKIN_PART)
        }
        "solar-power" -> if (weather.sunny) suffer(max / SOLAR_POWER_PART)
        "hydration" -> if (weather.rainy && holder.status != null) {
            announce(side)
            cure(side)
        }
    }
}

/**
 * Moves the stats of [side] on behalf of [from]. The drops made by the other side may be blocked,
 * which is not told for the [secondary] effects of a move.
 * What a Mirror Herb has [mirrored] is not copied again.
 */
internal fun BattleTurn.boost(
    side: SideId,
    changes: List<Pair<Stat, Int>>,
    from: SideId,
    secondary: Boolean = false,
    mirrored: Boolean = false,
    /** It comes from what was laid on its side, so what [from] has goes through nothing */
    laid: Boolean = false,
) {
    if (active(side).fainted) return
    val foe = from != side
    var blocked = false
    var misted = false
    var lowered = false
    var rose = false
    var kept = false
    val raised = mutableMapOf<Stat, Int>()
    for ((stat, change) in changes) {
        val target = active(side)
        val against = if (laid) target.ability else target.abilityAgainst(active(from))
        val delta = change * (ABILITIES[against]?.stages ?: 1)
        val misty = if (laid) Barrier.MIST in state.side(side).barriers else shelters(Barrier.MIST, side, from)
        if (delta < 0 && misty) {
            misted = true
            continue
        }
        val ability = if (foe) against else target.ability
        if (foe && delta < 0 && stat in ABILITIES[ability]?.blocksDrops.orEmpty()) {
            blocked = true
            continue
        }
        if (foe && delta < 0 && target.carries(CLEAR_AMULET)) {
            kept = true
            continue
        }
        val before = target.stage(stat)
        val after = (before + delta).coerceIn(-BattleConfig.MAX_STAGE, BattleConfig.MAX_STAGE)
        update(side) { it.copy(stages = it.stages + (stat to after)) }
        emit(BattleEvent.StatChanged(side, stat, after - before, after))
        // What goes the other way round, or twice as far, gives it away
        if (delta != change && after != before) learn(side)
        if (after < before) lowered = true
        if (after > before) rose = true
        if (after > before && !mirrored) raised[stat] = after - before
    }
    if (lowered) update(side) { it.copy(volatiles = it.volatiles + Volatile.LOWERED) }
    if (rose) update(side) { it.copy(volatiles = it.volatiles + Volatile.RAISED) }
    noteStages(side, raised, lowered)
    if (misted && !secondary) holds(Barrier.MIST, side)
    if (blocked && !secondary) {
        announce(side)
        message(MessageKey.STAT_NOT_LOWERED, side)
    }
    if (kept && !secondary) activateItem(side, spent = false)
    if (foe && lowered) {
        when (active(side).ability) {
            "defiant" -> trigger(side, Stat.ATTACK, 2)
            "competitive" -> trigger(side, Stat.SPECIAL_ATTACK, 2)
        }
    }
}

/** The ability of [side] raises one of its stats; silent when it is already at its limit */
internal fun BattleTurn.trigger(side: SideId, stat: Stat, delta: Int) {
    if (active(side).fainted || active(side).stage(stat) >= BattleConfig.MAX_STAGE) return
    announce(side)
    boost(side, listOf(stat to delta), side)
}

/** The ability of [holder] gives [status] to [target], when it can take it */
internal fun BattleTurn.afflict(holder: SideId, target: SideId, status: Status) {
    if (!canTake(target, status, holder)) return
    announce(holder)
    inflict(target, status, holder)
}

internal fun BattleTurn.spores(side: SideId, hit: Hit) {
    val attacker = active(hit.attacker)
    val immune = "grass" in attacker.types || attacker.ability == "overcoat" || attacker.goggled
    if (!touches(attacker, hit.move) || immune) return
    val roll = random.nextInt(100)
    val status = when {
        roll < 11 -> Status.SLEEP
        roll < 21 -> Status.PARALYSIS
        roll < 30 -> Status.POISON
        else -> return
    }
    afflict(side, hit.attacker, status)
}

internal fun opposite(one: Combatant, other: Combatant): Boolean =
    setOf(one.pokemon.gender, other.pokemon.gender) == setOf("male", "female")

internal fun BattleTurn.charm(side: SideId, hit: Hit) {
    val attacker = active(hit.attacker)
    if (!touches(attacker, hit.move) || attacker.fainted || attacker.infatuated) return
    if (attacker.ability == "oblivious" || !opposite(active(side), attacker) || !chance(CHARM_CHANCE)) return
    announce(side)
    fallInLove(hit.attacker)
}

/** Cursed Body disables the move that hit it */
internal fun BattleTurn.curse(side: SideId, hit: Hit) {
    val attacker = active(hit.attacker)
    if (attacker.fainted || attacker.disabled != null || attacker.moves.none { it.id == hit.move }) return
    if (!chance(CURSE_CHANCE)) return
    announce(side)
    update(hit.attacker) { it.copy(disabled = Disabled(hit.move, DISABLED_TURNS)) }
    emit(BattleEvent.Message(MessageKey.DISABLED, hit.attacker, move = hit.move))
}

/** At the end of a turn, a disabled move gets closer to coming back */
internal fun BattleTurn.wearOffDisable(side: SideId) {
    val disabled = active(side).disabled ?: return
    val left = disabled.turns - 1
    update(side) { it.copy(disabled = if (left > 0) disabled.copy(turns = left) else null) }
    if (left == 0) emit(BattleEvent.Message(MessageKey.DISABLE_ENDED, side, move = disabled.move))
}

internal fun BattleTurn.aftermath(side: SideId, hit: Hit) {
    val attacker = active(hit.attacker)
    if (!active(side).fainted || attacker.fainted || !touches(attacker, hit.move)) return
    if (attacker.ability == "damp" || attacker.ability == "magic-guard") return
    announce(side)
    hurt(hit.attacker, maxOf(attacker.stats.hp / 4, 1), DamageSource.ABILITY)
}

internal fun BattleTurn.intimidate(side: SideId) {
    val other = side.other
    val moves = active(other).canChange(Stat.ATTACK, -1)
    announce(side)
    if (active(other).substitute > 0) {
        message(MessageKey.NO_EFFECT, other)
        return
    }
    if (active(other).rules?.blocksIntimidate == true) {
        announce(other)
        message(MessageKey.STAT_NOT_LOWERED, other)
        rouse(other, moves)
        return
    }
    boost(other, listOf(Stat.ATTACK to -1), side)
    if (active(other).ability == "rattled") trigger(other, Stat.SPEED, 1)
    rouse(other, moves)
}

internal fun BattleTurn.download(side: SideId) {
    val foe = active(side.other)
    fun staged(value: Int, stat: Stat) = value * (2 + maxOf(foe.stage(stat), 0)) / (2 + maxOf(-foe.stage(stat), 0))
    val (defense, specialDefense) = foe.defenses(conditions)
    val weakerSpecial = staged(defense, Stat.DEFENSE) >= staged(specialDefense, Stat.SPECIAL_DEFENSE)
    trigger(side, if (weakerSpecial) Stat.SPECIAL_ATTACK else Stat.ATTACK, 1)
}

/** Wonder Guard is the only one that Trace copies and the moves do not */
private val UNTRACEABLE = UNCOPYABLE - "wonder-guard"

internal fun BattleTurn.trace(side: SideId) {
    val ability = active(side.other).ability
    if (ability in UNTRACEABLE || ability !in ABILITIES || shieldsAbility(side)) return
    announce(side)
    update(side) { it.copy(abilityOverride = ability) }
    SideId.entries.forEach { learn(it, ability) }
    emit(BattleEvent.Message(MessageKey.TRACED, side, ability = ability))
    cureImmune(side)
    runEntry(side)
}

/** A copied ability also gets rid of what it does not allow */
internal fun BattleTurn.cureImmune(side: SideId) {
    val blocked = active(side).rules?.blocksStatus.orEmpty()
    if (active(side).status in blocked) {
        announce(side)
        cure(side)
    }
}

/** How strong Forewarn thinks a move is */
private fun threat(move: Move): Int = when {
    move.id == "counter" || move.id == "mirror-coat" || move.id == "metal-burst" -> 120
    MoveFlags.has(move.id, "ohko") -> 150
    move.damageClass == "status" -> 0
    else -> move.power ?: 80
}

internal fun BattleTurn.forewarn(side: SideId) {
    val moves = active(side.other).moves.map { moveOf(it.id) }.filter { threat(it) > 0 }
    val strongest = moves.maxOfOrNull(::threat) ?: return
    val warned = moves.filter { threat(it) == strongest }
    val move = if (warned.size == 1) warned.first() else warned[random.nextInt(warned.size)]
    announce(side)
    emit(BattleEvent.Message(MessageKey.FOREWARNED, side, move = move.id))
}

internal fun BattleTurn.anticipate(side: SideId) {
    val self = active(side)
    val dangerous = active(side.other).moves.map { moveOf(it.id) }.any {
        it.damageClass != "status" && (effectiveness(it.type, self.types) > 1 || MoveFlags.has(it.id, "ohko"))
    }
    if (!dangerous) return
    announce(side)
    message(MessageKey.ANTICIPATES, side)
}

internal fun BattleTurn.impersonate(side: SideId) {
    if (active(side).transformed != null || active(side.other).run { transformed != null || substitute > 0 || guise != null }) return
    announce(side)
    transform(side)
}

/** Flash Fire takes the flames of a move */
internal fun BattleTurn.kindle(side: SideId) {
    if (active(side).flashFired) {
        message(MessageKey.NO_EFFECT, side)
        return
    }
    update(side) { it.copy(flashFired = true) }
    emit(BattleEvent.Boost(side, "fire"))
}

/** Blaze and the like tell of themselves the first time they power up a move since coming out */
internal fun BattleTurn.announcePinch(side: SideId, move: Move) {
    val user = active(side)
    val type = user.rules?.pinch ?: return
    if (user.pinchAnnounced || move.type != type || move.damageClass == "status" || !user.pinched) return
    announce(side)
    update(side) { it.copy(pinchAnnounced = true) }
    emit(BattleEvent.Boost(side, type))
}

/** Whether the other side has already done what it was going to do */
internal fun BattleTurn.movesLast(side: SideId): Boolean =
    side.other in moved || actions[side.other] !is Action.UseMove

internal fun rivalry(user: Combatant, target: Combatant): Double {
    val gender = user.pokemon.gender ?: return 1.0
    return when {
        target.pokemon.gender == gender -> 1.25
        opposite(user, target) -> 0.75
        else -> 1.0
    }
}

/** The side whose Damp keeps [side] from blowing up, if any */
internal fun BattleTurn.dampSide(side: SideId): SideId? {
    val user = active(side)
    return when {
        user.ability == "damp" -> side
        !active(side.other).fainted && active(side.other).abilityAgainst(user) == "damp" -> side.other
        else -> null
    }
}

/** What the ability of the target, and the Poison Touch of the attacker, do about a hit */
internal fun BattleTurn.afterHit(side: SideId, hit: Hit) {
    active(side).rules?.damaged?.invoke(this, side, hit)
    meetReady(side, hit)
    val target = active(side)
    val attacker = active(hit.attacker)
    if (attacker.ability == "poison-touch" && !target.fainted && makesContact(attacker, hit.move) &&
        !target.shrugsOff(attacker) && chance(POISON_TOUCH_CHANCE)
    ) {
        afflict(hit.attacker, side, Status.POISON)
    }
}

/** Whether a Wonder Guard keeps [move] off [holder]: any attack that is not super effective, but for those without a type */
internal fun wardsOff(move: Move, attacker: Combatant, holder: Combatant, weather: Weather?): Boolean =
    move.damageClass != "status" && move.type in TYPES && multiplierOf(move, attacker, holder, weather) <= 1

/** The ability of [side] takes one [part] of its maximum HP from [target] */
internal fun BattleTurn.prick(side: SideId, target: SideId, part: Int) {
    val victim = active(target)
    if (victim.fainted) return
    // Which is not told, but shows
    if (victim.ability == "magic-guard") return learn(target)
    announce(side)
    hurt(target, maxOf(victim.stats.hp / part, 1), DamageSource.ABILITY)
}

/** Whoever touches a Mummy has its ability from then on, unless it cannot lose its own */
internal fun BattleTurn.wrap(side: SideId, hit: Hit) {
    val target = hit.attacker
    val attacker = active(target)
    if (!touches(attacker, hit.move) || attacker.fainted) return
    if (attacker.baseAbility == MUMMY || attacker.baseAbility in PERMANENT) return
    announce(side)
    if (shieldsAbility(target)) return
    loseAbility(target, BattleEvent.Message(MessageKey.ABILITY_CHANGED, target, ability = MUMMY)) {
        it.copy(abilityOverride = MUMMY)
    }
    learn(target, MUMMY)
}

/** A Truant one is going to lose its next turn */
internal fun BattleTurn.loaf(side: SideId) = update(side) { it.copy(volatiles = it.volatiles + Volatile.LOAFING) }

/** Whether the Truant of [side] makes it lose this turn. If it does not, it will lose the next one */
internal fun BattleTurn.loafs(side: SideId): Boolean {
    if (active(side).ability != TRUANT) return false
    if (Volatile.LOAFING !in active(side).volatiles) {
        loaf(side)
        return false
    }
    rested(side)
    announce(side)
    message(MessageKey.LOAFING, side)
    return true
}

/** It has already lost a turn, to its Truant or to something else that lets it rest */
internal fun BattleTurn.rested(side: SideId) = update(side) { it.copy(volatiles = it.volatiles - Volatile.LOAFING) }

/** Whether its Truant is going to make it lose its turn */
internal val Combatant.loafing: Boolean get() = ability == TRUANT && Volatile.LOAFING in volatiles

/** Ends of turn a Slow Start lasts, without that of the turn it comes out in the middle of */
internal const val SLOW_TURNS = 5

/** Whether its Slow Start still halves its Attack and its Speed */
internal val Combatant.slowed: Boolean get() = ability == SLOW_START && slowTurns > 0

internal fun BattleTurn.startSlowly(side: SideId) {
    update(side) { it.copy(slowTurns = SLOW_TURNS) }
    announce(side)
    message(MessageKey.SLOW_START, side)
}

/** At the end of each turn, a Slow Start gets closer to its end */
internal fun BattleTurn.speedUp(side: SideId) {
    if (side in arrived || !active(side).slowed) return
    update(side) { it.copy(slowTurns = it.slowTurns - 1) }
    if (active(side).slowTurns == 0) message(MessageKey.SLOW_START_ENDED, side)
}

/** The ability of [side] leaves it with [type] alone; false when it already was so */
private fun BattleTurn.dye(side: SideId, type: String): Boolean {
    if (type !in TYPES || active(side).types == listOf(type) || active(side).setInItsTypes) return false
    announce(side)
    update(side) { it.retyped(listOf(type)) }
    emit(BattleEvent.Message(MessageKey.TYPE_CHANGED, side, pokemonType = type))
    return true
}

/** Protean takes the type of the [move] that [side] is about to use, once each time it comes out */
internal fun BattleTurn.takeTypeOf(side: SideId, move: Move) {
    val user = active(side)
    if (user.ability != PROTEAN || Volatile.RECOLOURED in user.volatiles) return
    if (dye(side, move.type)) update(side) { it.copy(volatiles = it.volatiles + Volatile.RECOLOURED) }
}

/** Color Change takes the [type] of the move that has just hit [side], when it is over */
internal fun BattleTurn.blendIn(side: SideId, type: String) {
    val target = active(side)
    if (target.ability == "color-change" && !target.fainted && type !in target.types) dye(side, type)
}

/** The poison that would hurt [side] heals it instead, if it has a Poison Heal; false when it has not */
internal fun BattleTurn.healByPoison(side: SideId): Boolean {
    val holder = active(side)
    if (holder.ability != POISON_HEAL) return false
    if (holder.hurt) {
        announce(side)
        heal(side, maxOf(holder.stats.hp / 8, 1))
    } else {
        learn(side)
    }
    return true
}
