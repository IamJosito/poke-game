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
        val state = BattleState(Team(player.map(::combatant)), Team(rival.map(::combatant)), rules)
        val turn = BattleTurn(state, random)
        turn.enterAll()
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
        val turn = BattleTurn(state.copy(turn = state.turn + 1), random)
        if (player == Action.Flee && state.player.current.lock == null) {
            turn.message(MessageKey.FLED, SideId.PLAYER)
            turn.finish(Outcome.FLED)
        } else {
            // A side that is locked does what it was doing, whatever was asked
            turn.actions = mapOf(SideId.PLAYER to player, SideId.RIVAL to rival).mapValues { (side, action) ->
                state.team(side).current.lock?.let { Action.UseMove(it.move) } ?: action
            }
            turn.play()
        }
        return TurnResult(turn.state, turn.events)
    }

    /**
     * The player chooses who comes out, which costs no turn. After a Teleport the turn was not
     * over, so what happens at its end happens to the one coming in.
     */
    fun replace(state: BattleState, index: Int, random: Random = Random.Default): TurnResult {
        require(state.phase == Phase.REPLACING) { "There is nobody to replace" }
        require(index in state.player.bench) { "That Pokémon cannot come out" }
        val teleported = !state.player.current.fainted
        val turn = BattleTurn(state.copy(phase = Phase.CHOOSING), random)
        turn.switchTo(SideId.PLAYER, index)
        if (teleported) turn.endTurn()
        return TurnResult(turn.state, turn.events)
    }

    private fun check(state: BattleState, side: SideId, action: Action) {
        val team = state.team(side)
        if (team.current.lock != null) return
        when (action) {
            is Action.Switch -> require(action.index in team.bench && !state.trapped(side)) {
                "That Pokémon cannot come out"
            }
            is Action.Flee -> require(side == SideId.PLAYER && state.rules.canFlee && !state.fleeBlocked()) {
                "Nobody can flee"
            }
            is Action.UseMove -> {
                val moves = team.usableMoves
                require(moves.isEmpty() || moves.any { it.id == action.move }) { "That move cannot be used" }
            }
        }
    }

    private fun BattleTurn.play() {
        for (side in order()) {
            // Over, or the player is choosing who comes out after a Teleport
            if (state.phase != Phase.CHOOSING) return
            if (side in dragged) continue
            val action = actions.getValue(side)
            if (action is Action.Switch) {
                switchTo(side, action.index)
            } else if (action is Action.UseMove && !active(side).fainted) {
                useMove(side, action.move)
                settleFaints(side)
            }
        }
        if (state.phase == Phase.CHOOSING) endTurn()
    }

    private fun BattleTurn.endTurn() {
        countWeather()
        for (side in bySpeed()) {
            if (ended) return
            weatherResidual(side)
            settleFaints(side)
        }
        for (side in bySpeed()) {
            if (ended) return
            grassyHeal(side)
            endOfTurn(side)
            settleFaints(side)
            if (ended) return
            trapDamage(side)
            settleFaints(side)
            if (ended) return
            futureSight(side)
            settleFaints(side)
            wearOffDisable(side)
            update(side) { it.copy(volatiles = it.volatiles - Volatile.ROOSTING) }
        }
        if (ended) return
        countTerrain()
        replaceFainted()
    }

    /**
     * Switching goes before any move; moves go by their priority and then by speed. The Teleport
     * of the player goes last, as the turn then waits for them to choose who comes out.
     */
    private fun BattleTurn.order(): List<SideId> {
        fun priority(side: SideId): Int {
            val action = actions.getValue(side) as? Action.UseMove ?: return Int.MAX_VALUE
            val lock = active(side).lock
            return when {
                lock?.kind == LockKind.RECHARGE -> 0
                lock == null && state.team(side).usableMoves.isEmpty() -> 0
                side == SideId.PLAYER && action.move == BattleConfig.TELEPORT -> Int.MIN_VALUE
                else -> Pokedex.move(action.move).priority
            }
        }
        // The sort is stable, so sides of the same priority stay in the order of their speed
        return bySpeed().sortedByDescending(::priority)
    }

    /**
     * Tells who has just fainted, pays the experience and ends the battle if a side has nobody
     * left; losing goes first when both run out at once.
     */
    private fun BattleTurn.settleFaints(actor: SideId) {
        for (side in listOf(actor.other, actor)) {
            if (!active(side).fainted || !fallen.add(side)) continue
            emit(BattleEvent.Fainted(side, causes[side]))
            state = state.copy(faintTurns = state.faintTurns + (side to state.turn))
            free(side.other)
            leaving(side)
            if (side == actor.other && side in knockedOut && active(actor).ability == "moxie") {
                trigger(actor, Stat.ATTACK, 1)
            }
            if (side == SideId.RIVAL) awardExperience()
        }
        if (state.player.beaten) {
            finish(Outcome.LOST)
        } else if (state.rival.beaten) {
            finish(Outcome.WON)
        }
    }

    /** The rival sends the next one out by itself; the player has to choose it */
    private fun BattleTurn.replaceFainted() {
        if (active(SideId.RIVAL).fainted) {
            switchTo(SideId.RIVAL, BattleAi.replacement(state))
        }
        if (active(SideId.PLAYER).fainted) {
            state = state.copy(phase = Phase.REPLACING)
        }
    }

    private fun BattleTurn.finish(outcome: Outcome) {
        if (ended) return
        if (outcome != Outcome.LOST) evolve()
        if (outcome == Outcome.WON) emit(rewards(state))
        state = state.copy(phase = Phase.ENDED, outcome = outcome)
        emit(BattleEvent.Ended(outcome))
    }
}
