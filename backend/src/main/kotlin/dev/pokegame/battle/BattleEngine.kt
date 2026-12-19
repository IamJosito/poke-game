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
    /** Every battle starts with the HP and PP full */
    fun start(player: List<NewPokemon>, rival: List<NewPokemon>, rules: BattleRules): BattleState {
        require(player.size in 1..BattleConfig.TEAM_SIZE && rival.size in 1..BattleConfig.TEAM_SIZE) {
            "Each side needs from 1 to ${BattleConfig.TEAM_SIZE} Pokémon"
        }
        return BattleState(Team(player.map(::combatant)), Team(rival.map(::combatant)), rules)
    }

    fun playTurn(state: BattleState, player: Action, rival: Action, random: Random = Random.Default): TurnResult {
        require(state.phase == Phase.CHOOSING) { "The battle is not waiting for a turn" }
        check(state, SideId.PLAYER, player)
        check(state, SideId.RIVAL, rival)
        val turn = BattleTurn(state.copy(turn = state.turn + 1), random)
        if (player == Action.Flee) {
            turn.message(MessageKey.FLED, SideId.PLAYER)
            turn.finish(Outcome.FLED)
        } else {
            turn.play(mapOf(SideId.PLAYER to player, SideId.RIVAL to rival))
        }
        return TurnResult(turn.state, turn.events)
    }

    /** The player chooses who comes out after a fainted one, which costs no turn */
    fun replace(state: BattleState, index: Int): TurnResult {
        require(state.phase == Phase.REPLACING) { "There is nobody to replace" }
        require(index in state.player.bench) { "That Pokémon cannot come out" }
        val turn = BattleTurn(state.copy(phase = Phase.CHOOSING), Random.Default)
        turn.switchTo(SideId.PLAYER, index)
        return TurnResult(turn.state, turn.events)
    }

    private fun check(state: BattleState, side: SideId, action: Action) {
        val team = state.team(side)
        when (action) {
            is Action.Switch -> require(action.index in team.bench) { "That Pokémon cannot come out" }
            is Action.Flee -> require(side == SideId.PLAYER && state.rules.canFlee) { "Nobody can flee" }
            is Action.UseMove -> {
                val moves = team.current.moves
                val struggles = moves.all { it.pp == 0 }
                require(struggles || moves.any { it.id == action.move && it.pp > 0 }) { "That move cannot be used" }
            }
        }
    }

    private fun BattleTurn.play(actions: Map<SideId, Action>) {
        for (side in order(actions)) {
            if (ended) return
            val action = actions.getValue(side)
            if (action is Action.Switch) {
                switchTo(side, action.index)
            } else if (action is Action.UseMove && !active(side).fainted) {
                useMove(side, action.move)
                settleFaints(side)
            }
        }
        for (side in bySpeed()) {
            if (ended) return
            endOfTurn(side)
            settleFaints(side)
        }
        if (!ended) replaceFainted()
    }

    /** The faster side first, at random when they are as fast */
    private fun BattleTurn.bySpeed(): List<SideId> {
        val player = active(SideId.PLAYER).speed()
        val rival = active(SideId.RIVAL).speed()
        val playerFirst = if (player == rival) random.nextInt(2) == 0 else player > rival
        return if (playerFirst) listOf(SideId.PLAYER, SideId.RIVAL) else listOf(SideId.RIVAL, SideId.PLAYER)
    }

    /** Switching goes before any move; moves go by their priority and then by speed */
    private fun BattleTurn.order(actions: Map<SideId, Action>): List<SideId> {
        fun priority(side: SideId): Int = when (val action = actions.getValue(side)) {
            is Action.UseMove ->
                if (active(side).moves.all { it.pp == 0 }) 0 else Pokedex.move(action.move).priority
            else -> Int.MAX_VALUE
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
            emit(BattleEvent.Fainted(side))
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
