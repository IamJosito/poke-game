package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random

/** The state after a turn and what happened in it */
data class TurnResult(val state: BattleState, val events: List<BattleEvent>)

/**
 * The rules of a battle, without database nor network: it takes the state and what each side does
 * and returns the new state and the events to play. It gives nothing by itself, the caller saves
 * the experience, the evolutions and the rewards.
 */
object BattleEngine {
    /** Every battle starts with the HP and PP full; the events are those of the entry abilities */
    fun start(
        player: List<NewPokemon>,
        rival: List<NewPokemon>,
        rules: BattleRules,
        random: Random = Random.Default,
    ): TurnResult {
        require(player.size in 1..BattleConfig.TEAM_SIZE && rival.size in 1..BattleConfig.TEAM_SIZE) {
            "Each side needs from 1 to ${BattleConfig.TEAM_SIZE} Pokémon"
        }
        val state = BattleState(
            Team(player.map { combatant(it, rules.levelCap) }),
            Team(rival.map(::combatant)),
            rules,
            eatenBerries = emptySet(),
        )
        val turn = BattleTurn(state, random)
        SideId.entries.forEach(turn::disguise)
        turn.faceOff()
        turn.enterAll()
        turn.eatBerries()
        turn.settleItems()
        if (turn.state.phase == Phase.REPLACING) turn.state = turn.state.copy(turnOver = true)
        return TurnResult(turn.state, turn.events)
    }

    /**
     * Plays a turn and, while the player has nothing to choose (recharging, charging or in a
     * rampage), the ones after it, in which the rival does what [next] says.
     */
    fun playTurn(
        state: BattleState,
        player: Action,
        rival: Action,
        random: Random = Random.Default,
        next: (BattleState) -> Action = { BattleAi.action(it, random) },
    ): TurnResult {
        require(!state.rules.versus) { "Each side of a versus battle chooses for itself" }
        require(state.phase == Phase.CHOOSING) { "The battle is not waiting for a turn" }
        check(state, SideId.PLAYER, player)
        check(state, SideId.RIVAL, rival)
        var result = singleTurn(state, player, rival, random)
        var chained = 0
        while (result.state.phase == Phase.CHOOSING && chained++ < BattleConfig.MAX_CHAINED_TURNS) {
            val lock = result.state.player.current.lock ?: break
            val turn = singleTurn(result.state, Action.UseMove(lock.move), next(result.state), random)
            result = TurnResult(turn.state, result.events + turn.events)
        }
        return result
    }

    private fun singleTurn(state: BattleState, player: Action, rival: Action, random: Random): TurnResult {
        val turn = BattleTurn(state.copy(turn = state.turn + 1, arrived = emptySet()), random)
        turn.countCoin()
        SideId.entries.forEach { side -> turn.update(side) { it.copy(volatiles = it.volatiles - Volatile.LOWERED - Volatile.RAISED) } }
        if (player == Action.Flee && state.player.current.lock == null) {
            turn.message(MessageKey.FLED, SideId.PLAYER)
            turn.finish(Outcome.FLED)
        } else {
            // A side that is locked does what it was doing, whatever was asked
            turn.actions = mapOf(SideId.PLAYER to player, SideId.RIVAL to rival).mapValues { (side, action) ->
                state.team(side).current.lock?.let { Action.UseMove(it.move) } ?: state.settled(side, action)
            }
            turn.play()
        }
        return TurnResult(turn.state, turn.events)
    }

    /** With no move to use it Struggles, whatever else it is told to use */
    private fun BattleState.settled(side: SideId, action: Action): Action =
        if (action is Action.UseMove && team(side).current.lock == null && usableMoves(side).isEmpty()) {
            Action.UseMove(BattleConfig.STRUGGLE)
        } else {
            action
        }

    /**
     * The player chooses who comes out, which costs no turn. After a Teleport, a Baton Pass or
     * what makes an item go off, unless it was between two turns, the turn was not over, so what is left of it happens to the one coming in.
     * After a Revival Blessing it is who is brought back that is chosen, and nobody comes out.
     */
    fun replace(state: BattleState, index: Int, random: Random = Random.Default): TurnResult {
        require(!state.rules.versus) { "Each side of a versus battle chooses for itself" }
        require(state.phase == Phase.REPLACING) { "There is nobody to replace" }
        require(index in state.choices(SideId.PLAYER)) { "That Pokémon cannot come out" }
        val halfway = !state.player.current.fainted && !state.turnOver
        val turn = BattleTurn(state.copy(phase = Phase.CHOOSING, turnOver = false), random)
        turn.place(SideId.PLAYER, index)
        turn.settleFaints(SideId.PLAYER)
        turn.goOn(halfway)
        return TurnResult(turn.state, turn.events)
    }

    /**
     * Goes on with a versus battle with what each side in [BattleState.awaiting] has chosen, and
     * nothing of the others: a turn, or who comes out. It plays one turn at most, also when both
     * sides are locked and so [actions] is empty.
     */
    fun playVersus(state: BattleState, actions: Map<SideId, Action>, random: Random = Random.Default): TurnResult {
        require(state.rules.versus) { "The rival of this battle is not a person" }
        require(state.phase != Phase.ENDED) { "The battle is over" }
        require(actions.keys == state.awaiting) { "Not the sides the battle is waiting for" }
        if (state.phase == Phase.REPLACING) return replaceVersus(state, actions, random)
        actions.forEach { (side, action) -> check(state, side, action) }
        // Those of the locked sides are replaced by what they were doing
        fun action(side: SideId) = actions[side] ?: Action.UseMove(checkNotNull(state.team(side).current.lock).move)
        return singleTurn(state, action(SideId.PLAYER), action(SideId.RIVAL), random)
    }

    private fun replaceVersus(state: BattleState, actions: Map<SideId, Action>, random: Random): TurnResult {
        val choices = actions.mapValues { (side, action) ->
            require(action is Action.Switch && action.index in state.choices(side)) {
                "That Pokémon cannot come out"
            }
            action.index
        }
        // As in replace, a Teleport leaves the end of the turn for the one coming in
        val halfway = !state.turnOver && choices.keys.any { !state.team(it).current.fainted }
        val turn = BattleTurn(state.copy(phase = Phase.CHOOSING, replacing = emptySet(), turnOver = false), random)
        if (choices.size == 2) {
            turn.switchBoth(choices)
        } else {
            choices.forEach { (side, index) -> turn.place(side, index) }
        }
        choices.keys.forEach { turn.settleFaints(it) }
        turn.goOn(halfway)
        return TurnResult(turn.state, turn.events)
    }

    /** What [side] has chosen: who comes out, or who a Revival Blessing is for */
    private fun BattleTurn.place(side: SideId, index: Int) =
        if (side in state.reviving) bringBack(side, index) else switchTo(side, index)

    /** Whether [side], which has to be one of [BattleState.awaiting], may do [action] now in a versus battle */
    fun allows(state: BattleState, side: SideId, action: Action): Boolean {
        require(side in state.awaiting) { "That side has nothing to choose" }
        if (state.phase == Phase.REPLACING) return action is Action.Switch && action.index in state.choices(side)
        return try {
            check(state, side, action)
            true
        } catch (_: IllegalArgumentException) {
            false
        }
    }

    /** [side] gives up a versus battle, which the other one wins; it may do so at any moment */
    fun forfeit(state: BattleState, side: SideId): TurnResult {
        require(state.rules.versus && state.phase != Phase.ENDED) { "There is no versus battle to give up" }
        val turn = BattleTurn(state, Random.Default)
        turn.lose(side)
        return TurnResult(turn.state, turn.events)
    }

    private fun check(state: BattleState, side: SideId, action: Action) {
        val team = state.team(side)
        // Before the lock, as one that changes nothing must not cost a ball
        if (action is Action.ThrowBall) {
            require(side == SideId.PLAYER && !state.rules.versus && state.allows(action)) { "No ball can be thrown" }
            return
        }
        if (team.current.lock != null) return
        when (action) {
            is Action.Switch -> require(action.index in team.bench && !state.trapped(side)) {
                "That Pokémon cannot come out"
            }
            is Action.Flee -> require(
                side == SideId.PLAYER && state.rules.canFlee && !state.rules.versus && !state.fleeBlocked(),
            ) {
                "Nobody can flee"
            }
            is Action.ThrowBall -> error("Already checked")
            is Action.UseMove -> {
                val moves = state.usableMoves(side)
                require(moves.isEmpty() || moves.any { it.id == action.move }) { "That move cannot be used" }
            }
        }
    }

    /**
     * Goes on once somebody has come out: with what was left of the turn, when it was stopped
     * [halfway], or else with who comes out for those the hazards have knocked out.
     */
    private fun BattleTurn.goOn(halfway: Boolean) {
        settleItems()
        if (ended) return
        // Who has come out may have made somebody else leave
        val left = state.pending - dragged
        if (state.phase == Phase.REPLACING) {
            state = state.copy(pending = left, turnOver = !halfway, arrived = state.arrived + arrived)
            return
        }
        if (!halfway) {
            replaceFainted()
            return
        }
        actions = left.mapValues { (side, action) -> state.settled(side, action) }
        flinched += state.flinched intersect left.keys
        struck += state.struck.filterKeys { it in left }
        hit += struck.keys
        arrived += state.arrived
        state = state.copy(pending = emptyMap(), flinched = emptySet(), struck = emptyMap(), arrived = emptySet())
        done += SideId.entries - actions.keys
        play(actions.keys.toList())
    }

    private fun BattleTurn.play(order: List<SideId> = order()) {
        for ((position, side) in order.withIndex()) {
            // Somebody using Pursuit may have gone before its turn
            if (side in dragged || side in done) continue
            val action = actions.getValue(side)
            if (action is Action.UseMove) getReady(order.drop(position))
            done += side
            if (action is Action.Switch) {
                if (escapes(side)) {
                    switchTo(side, action.index)
                    settleFaints(side)
                    settleItems()
                }
            } else if (action is Action.ThrowBall) {
                throwBall(action)
            } else if (action is Action.UseMove && !active(side).fainted) {
                useMove(side, action.move)
                standDown(side)
                expel()
                settleFaints(side)
                settleItems()
                departing?.let { depart(it) }
                instructed?.let { (target, move) -> repeatMove(target, move) }
            }
            if (state.phase == Phase.CHOOSING) continue
            // Over, or somebody is choosing who comes out after a Teleport, a Baton Pass or an item
            if (!ended) {
                val left = order.drop(position + 1).filterNot { it in dragged || it in done }
                state = state.copy(
                    pending = left.associateWith(actions::getValue),
                    flinched = flinched intersect left.toSet(),
                    struck = struck.filterKeys { it in left },
                    arrived = arrived.toSet(),
                )
            }
            return
        }
        // Somebody has used Teleport in a versus battle
        if (state.replacing.isNotEmpty()) state = state.copy(phase = Phase.REPLACING) else endTurn()
    }

    /** Whoever has been told to with Instruct uses its last move again, and then may still have its own turn */
    private fun BattleTurn.repeatMove(side: SideId, move: String) {
        instructed = null
        if (state.phase != Phase.CHOOSING || active(side).fainted || side in dragged) return
        val before = state.team(side).active
        useMove(side, move)
        expel()
        settleFaints(side)
        settleItems()
        departing?.let { depart(it) }
        // If it leaves, what it was going to do goes with it
        val leaves = state.team(side).active != before || side in state.replacing || side in state.passing ||
            state.leavingWith(side) != null
        if (leaves) done += side
    }

    /**
     * The user of a move that makes it leave, but for Teleport and Baton Pass, does it once the move is
     * over. As with those, whoever plays it then chooses who comes out, and the AI does it at once
     */
    private fun BattleTurn.depart(departure: Departure) {
        departing = null
        val side = departure.side
        if (ended || active(side).fainted || side in dragged) return
        if (state.phase == Phase.CHOOSING && departure.chased && !escapes(side)) return
        when {
            // Something the other one held may be making it leave too
            state.rules.versus -> state = state.copy(phase = Phase.REPLACING, replacing = state.replacing + side)
            side == SideId.PLAYER -> state = state.copy(phase = Phase.REPLACING)
            else -> {
                switchTo(side, BattleAi.replacement(state))
                settleFaints(side)
                settleItems()
            }
        }
    }

    /**
     * Whether [side], which has chosen to leave or has used a move for it, gets to do it: a Pursuit hits
     * it on its way out. It is of no use against Teleport, Baton Pass nor Shed Tail
     */
    private fun BattleTurn.escapes(side: SideId): Boolean {
        if (!chased(side)) return true
        val hunter = side.other
        done += hunter
        chasing = hunter
        update(side) { it.copy(bonded = false) }
        useMove(hunter, PURSUIT)
        chasing = null
        expel()
        settleFaints(hunter)
        settleItems()
        return state.phase == Phase.CHOOSING && !active(side).fainted && side !in dragged
    }

    private fun BattleTurn.endTurn() {
        if (state.ionized) state = state.copy(ionized = false)
        countWeather()
        for (side in bySpeed()) {
            if (ended) return
            weatherResidual(side)
            settleFaints(side)
        }
        SideId.entries.forEach(::fulfilWish)
        for (side in bySpeed()) {
            if (ended) return
            grassyHeal(side)
            itemTurnEnd(side, early = true)
            if (active(side).fainted) settleFaints(side)
        }
        // Black Sludge may have knocked out the last one
        if (ended) return
        bySpeed().forEach(::recoverByItself)
        if (!eachSide(::drainSeed) || !eachSide(::endOfTurn)) return
        // Who goes first is only looked at when somebody has them, as it may be drawn
        if (SideId.entries.any { active(it).dreaming } && !eachSide(::dreamBadly)) return
        if (!eachSide(::curseDamage)) return
        for (side in bySpeed()) {
            if (ended) return
            trapDamage(side)
            settleFaints(side)
            if (ended) return
            squeeze(side)
            saltDamage(side)
            settleFaints(side)
            if (ended) return
            futureSight(side)
            settleFaints(side)
            if (ended) return
            wearOffTaunt(side)
            wearOffEncore(side)
            wearOffDisable(side)
            wearOffEmbargo(side)
            wearOffOwnMoves(side)
            wearOffLasting(side)
            standDown(side)
            update(side) { it.copy(volatiles = it.volatiles - Volatile.ROOSTING - Volatile.ELECTRIFIED - Volatile.POWDERED) }
        }
        if (ended) return
        countSides()
        bySpeed().forEach(::dozeOff)
        eatBerries()
        for (side in countPerish(bySpeed())) {
            perish(side)
            settleFaints(side)
            // The first one of the last two to fall loses
            if (ended) return
        }
        countTerrain()
        for (side in abilityTurnEnds()) {
            active(side).rules?.turnEnd?.invoke(this, side)
            settleFaints(side)
            if (ended) return
        }
        gatherItems()
        for (side in itemTurnEnds()) {
            itemTurnEnd(side)
            settleFaints(side)
            if (ended) return
        }
        replaceFainted()
    }

    /** Something that may knock out either side, the faster one first; false once the battle is over */
    private fun BattleTurn.eachSide(happens: (SideId) -> Unit): Boolean {
        for (side in bySpeed()) {
            happens(side)
            // Leech Seed may turn against who it feeds
            settleFaints(side)
            if (ended) return false
        }
        return true
    }

    /**
     * Switching and throwing a ball go before any move; moves go by their priority, by what the items held do, which
     * may be eaten for it, and then by speed. The Teleport of a person goes last, as the turn then
     * waits for them to choose who comes out.
     */
    private fun BattleTurn.order(): List<SideId> {
        fun priority(side: SideId): Int {
            val action = actions.getValue(side) as? Action.UseMove ?: return Int.MAX_VALUE
            val lock = active(side).lock
            return when {
                lock?.kind == LockKind.RECHARGE -> 0
                action.move == BattleConfig.STRUGGLE -> 0
                action.move == BattleConfig.TELEPORT && (side == SideId.PLAYER || state.rules.versus) -> Int.MIN_VALUE
                else -> Pokedex.move(action.move).usedBy(active(side), active(side.other), conditions).priority
            }
        }
        val speeds = bySpeed()
        val moving = speeds.filter { actions.getValue(it) is Action.UseMove }
        // Nothing makes a Stall go even later, so it does not matter what it holds
        fun stalls(side: SideId) = active(side).ability == STALL
        val rushing = rushing(moving)
        // The sort is stable, so sides of the same priority stay in the order of their speed
        fun place(side: SideId) = when (side) {
            in rushing -> 1
            in moving -> if (stalls(side)) -1 else itemOrder(side)
            else -> 0
        }
        fun sorted(place: (SideId) -> Int) =
            speeds.sortedWith(compareByDescending(::priority).thenByDescending(place))
        val order = sorted(::place)
        // Seen only when it would have gone before without it
        moving.filter { place(it) < 0 && active(it).lock?.kind != LockKind.RECHARGE }
            .filter { slowed -> sorted { if (it == slowed) 0 else place(it) } != order }
            .forEach { if (stalls(it)) learn(it) else activateItem(it, spent = false) }
        if (moving.size == 2 && priority(moving.first()) == priority(moving.last())) noticeSpeed(moving.first())
        return order
    }

    /**
     * Tells who has just fainted, pays the experience and ends the battle if a side has nobody
     * left; if it goes on, those that are out eat the berries they need after what has happened.
     * When both run out at once the player loses or, in a versus battle, the [actor] that brought it
     * about.
     */
    private fun BattleTurn.settleFaints(actor: SideId) {
        var bonder: SideId? = null
        for (side in listOf(actor.other, actor)) {
            if (!active(side).fainted || !fallen.add(side)) continue
            // Told while its user can still be seen
            if (side == actor.other && takeAlong(side)) bonder = side
            if (side == actor.other) holdGrudge(side)
            emit(BattleEvent.Fainted(side, causes[side]))
            state = state.copy(faintTurns = state.faintTurns + (side to state.turn))
            free(side.other)
            update(side.other) { it.copy(syrup = 0, volatiles = it.volatiles - Volatile.OCTOLOCKED) }
            leaving(side)
            if (side == actor.other && side in knockedOut && active(actor).ability == "moxie") {
                trigger(actor, Stat.ATTACK, 1)
            }
            val gains = side == SideId.RIVAL || state.rules.versus
            if (gains && state.rules.givesExperience) awardExperience(side.other)
        }
        val beaten = SideId.entries.filter { state.team(it).beaten }
        if (beaten.isEmpty()) return eatBerries()
        // Whoever is taken along falls last, and so wins
        if (beaten.size == 2 && bonder != null) return lose(bonder)
        // The user of a Final Gambit is the first to fall
        if (beaten.size == 2 && causes[actor] == FINAL_GAMBIT) return lose(actor)
        lose(if (state.rules.versus && beaten.size == 2) actor else beaten.first())
    }

    /**
     * What the items that wait for a move to end, or for somebody to come out, do then: the stats
     * Mirror Herb copies go first, and then who leaves with Eject Button or Eject Pack. For a person
     * the battle stops until they choose who comes out; the AI does it at once.
     */
    private fun BattleTurn.settleItems() {
        settleForms()
        while (!ended && state.phase == Phase.CHOOSING && state.replacing.isEmpty()) {
            copyRaises()
            val side = leaver() ?: return
            // What it was going to do in this turn goes with it
            dragged += side
            done += side
            when {
                state.rules.versus -> state = state.copy(phase = Phase.REPLACING, replacing = setOf(side))
                side == SideId.PLAYER -> state = state.copy(phase = Phase.REPLACING)
                else -> {
                    switchTo(side, BattleAi.replacement(state))
                    settleFaints(side)
                }
            }
        }
    }

    /** The AI sends the next one out by itself; people have to choose it */
    private fun BattleTurn.replaceFainted() {
        settleItems()
        if (state.rules.versus) {
            val replacing = state.replacing + SideId.entries.filter { active(it).fainted }
            if (!ended && replacing.isNotEmpty()) {
                state = state.copy(phase = Phase.REPLACING, replacing = replacing, turnOver = true)
            }
            return
        }
        // The hazards may knock it out as well, and coming out may make somebody else leave
        while (!ended && state.phase == Phase.CHOOSING && active(SideId.RIVAL).fainted) {
            switchTo(SideId.RIVAL, BattleAi.replacement(state))
            settleFaints(SideId.RIVAL)
            settleItems()
        }
        if (ended) return
        if (state.phase == Phase.REPLACING || active(SideId.PLAYER).fainted) {
            state = state.copy(phase = Phase.REPLACING, turnOver = true)
        }
    }

    private fun BattleTurn.lose(side: SideId) = finish(if (side == SideId.PLAYER) Outcome.LOST else Outcome.WON)
}

/** Nothing evolves for who loses, and a versus battle has no rewards here */
internal fun BattleTurn.finish(outcome: Outcome) {
    if (ended) return
    if (outcome != Outcome.LOST) {
        evolve(SideId.PLAYER)
    } else if (state.rules.versus) {
        evolve(SideId.RIVAL)
    }
    if (outcome == Outcome.WON && !state.rules.versus) emit(rewards(state))
    state = state.copy(
        phase = Phase.ENDED,
        outcome = outcome,
        replacing = emptySet(),
        passing = emptySet(),
        shedding = emptySet(),
        reviving = emptySet(),
        pending = emptyMap(),
    )
    emit(BattleEvent.Ended(outcome))
}
