package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.pokedex.Pokedex
import kotlin.test.Test
import kotlin.test.assertEquals

/** The only one that officially does nothing at all */
private const val SPLASH = "splash"

/** What only tells that a move has done nothing */
private val NOTHING = setOf(MessageKey.FAILED, MessageKey.NO_EFFECT, MessageKey.TRAP_UNSPRUNG, MessageKey.LOST_FOCUS)

/** Every move that can be used, to be sure that none of them has been left without an effect */
class EveryMoveTest : DuelTest() {
    /** A situation some moves need, the move of the foe in it included */
    private class Case(val foeMove: String = SPLASH, val change: (BattleState) -> BattleState = { it })

    private fun BattleState.both(change: (Combatant) -> Combatant) = withPlayer(change).withRival(change)
    private fun BattleState.slowly() = withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }
    private fun marked(last: String): (Combatant) -> Combatant = { it.copy(lastMove = last, lastUsed = last, acted = true) }

    private val cases = listOf(
        Case(),
        // With something to give back, to answer to or to repeat
        Case("tackle") { it.slowly() },
        Case("swift") { it.slowly() },
        Case("tackle"),
        Case("quick-attack"),
        Case("swords-dance"),
        Case { state -> state.withRival(marked("tackle")).copy(lastMove = "tackle") },
        Case { it.slowly() },
        // What the target has
        Case { state -> state.withRival { it.copy(status = Status.SLEEP, statusTurns = 4) } },
        Case { state -> state.withRival { it.copy(status = Status.POISON) } },
        Case { state -> state.withRival { it.copy(stages = mapOf(Stat.ATTACK to 2, Stat.DEFENSE to 1)) } },
        Case { state -> state.withRival { it.copy(heldItem = "oran-berry", itemSeen = true, typeOverride = listOf("water")) } },
        Case { state -> state.withRival { it.copy(hp = 300, abilityOverride = "sturdy", typeOverride = listOf("fire")) }.withPlayer { it.copy(abilityOverride = "keen-eye") } },
        Case { state -> state.withRival { it.copy(typeOverride = listOf("grass", "ghost")) } },
        Case { state -> state.withRival { it.copy(pokemon = it.pokemon.copy(gender = "female")) }.withPlayer { it.copy(pokemon = it.pokemon.copy(gender = "male")) } },
        // What its user has
        Case { state -> state.withPlayer { it.copy(status = Status.SLEEP, statusTurns = 4) } },
        Case { state -> state.withPlayer { it.copy(status = Status.BURN) } },
        Case { state -> state.withPlayer { it.copy(stockpile = 2, ateBerry = true, stages = mapOf(Stat.ATTACK to 2, Stat.SPEED to -2)) } },
        Case { state -> state.withPlayer { it.copy(heldItem = "sitrus-berry") } },
        Case { state -> state.withPlayer { it.copy(spentItem = "sitrus-berry", usedItem = UsedItem("sitrus-berry", ItemOwner(me, 0), 1)) } },
        Case { state -> state.withPlayer { it.copy(typeOverride = listOf("electric", "grass"), abilityOverride = "plus") } },
        Case { state -> state.withPlayer { it.copy(usedMoves = setOf(SPLASH, "tackle"), acted = true) } },
        // What is on the field
        Case { it.copy(weather = WeatherState(Weather.SNOW, 5)) },
        Case { it.copy(terrain = TerrainState(Terrain.ELECTRIC, 5)) },
        Case { it.copy(sides = mapOf(me to SideState(hazards = mapOf(Hazard.SPIKES to 1)))) },
    )

    /** With half its HP and somebody else on each side, one of them fainted */
    private fun arena(move: String): BattleState {
        fun team(vararg moves: String, id: Int) = listOf(plain(id, *moves), plain(RATTATA, "tackle"), plain(PIKACHU, "swift"))
        val state = teams(team(move, "tackle", SPLASH, id = speciesFor(move)), team(SPLASH, "tackle", "swift", "swords-dance", "quick-attack", id = SNORLAX))
        return state.copy(player = state.player.copy(members = state.player.members.mapIndexed { index, it -> if (index == 2) it.copy(hp = 0) else it }))
            .both { it.copy(stats = it.stats.copy(hp = 900), hp = 900) }
            .withPlayer { it.copy(hp = 500) }
    }

    /** The only ones that can use some moves are not in the game */
    private fun speciesFor(move: String): Int = when (move) {
        "dark-void" -> DARKRAI
        in EXCLUSIVE_HERE -> SNORLAX
        else -> charizard
    }

    /** Whether using [move] in this one adds something to doing nothing */
    private fun Case.works(move: String): Boolean {
        val state = change(arena(move))
        // In this one it is not allowed, as without a berry to belch
        if (state.usableMoves(me).none { it.id == move }) return false
        fun BattleState.after(used: String) = BattleEngine.playTurn(this, Action.UseMove(used), Action.UseMove(foeMove), Always(0))
        val idle = state.after(SPLASH)
        val done = state.after(move)
        val left = idle.events.toMutableList()
        val told = done.events.filterNot { left.remove(it) || it is MoveUsed || it is Missed || (it is Message && it.key in NOTHING) }
        // Some only make somebody choose, or leave something for later
        return told.isNotEmpty() || done.state.phase != idle.state.phase || done.state.made != idle.state.made
    }

    @Test
    fun `every move that can be used does something`() {
        val moves = Pokedex.moveIds - Pokedex.disabledMoves
        assertEquals(835, moves.size)
        val idle = moves.filter { move -> cases.none { it.works(move) } }
        assertEquals((EXCLUSIVE_HERE + SPLASH).sorted(), idle.sorted())
    }

    private companion object {
        const val DARKRAI = 491

        /** Only for Morpeko and Hoopa Unbound, as in the games */
        val EXCLUSIVE_HERE = setOf("aura-wheel", "hyperspace-fury")
    }
}
