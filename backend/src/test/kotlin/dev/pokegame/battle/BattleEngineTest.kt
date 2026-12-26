package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Ended
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.Switched
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class BattleEngineTest {
    private val charmander = pokemon(CHARMANDER, 15, "scratch")
    private val rattata = pokemon(RATTATA, 12, "tackle")

    @Test
    fun `a turn gives the new state and its events in order`() {
        val result = battle(charmander, rattata).turn()

        assertEquals(
            listOf(
                MoveUsed(SideId.PLAYER, "scratch"),
                Damage(SideId.RIVAL, 11, 21, DamageSource.MOVE),
                MoveUsed(SideId.RIVAL, "tackle"),
                Damage(SideId.PLAYER, 9, 32, DamageSource.MOVE),
            ),
            result.events,
        )
        assertEquals(2, result.state.turn)
        assertEquals(34, result.state.player.current.moves.single().pp)
        assertEquals(Phase.CHOOSING, result.state.phase)
    }

    @Test
    fun `the state and the events can be stored and sent`() {
        val result = battle(charmander, rattata).turn()

        assertEquals(result.state, Json.decodeFromString(Json.encodeToString(result.state)))
        assertEquals(result.events, Json.decodeFromString<List<BattleEvent>>(Json.encodeToString(result.events)))
        val action: Action = Action.Switch(1)
        assertEquals(action, Json.decodeFromString<Action>(Json.encodeToString(action)))
    }

    @Test
    fun `priority goes before speed`() {
        val result = battle(charmander, pokemon(RATTATA, 2, "quick-attack")).turn()

        assertEquals(SideId.RIVAL, result.all<MoveUsed>().first().side)
    }

    @Test
    fun `a speed tie is decided at random`() {
        val state = battle(rattata, rattata)

        assertEquals(SideId.RIVAL, state.turn(Unlucky()).all<MoveUsed>().first().side)
        assertEquals(SideId.PLAYER, state.turn(Lucky()).all<MoveUsed>().first().side)
    }

    @Test
    fun `switching costs the turn and goes before the attacks`() {
        val state = BattleEngine.start(listOf(charmander, pokemon(SQUIRTLE, 15, "tackle")), listOf(rattata), TRAINER).state

        val result = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("tackle"), Unlucky())

        assertEquals(Switched(SideId.PLAYER, 0, 1), result.events.first())
        assertEquals(listOf(SideId.RIVAL), result.all<MoveUsed>().map { it.side })
        assertEquals(1, result.state.player.active)
        assertTrue(result.state.player.current.hp < result.state.player.current.stats.hp)
    }

    @Test
    fun `without PP it struggles and loses a quarter of its HP`() {
        val state = battle(charmander, rattata).withPlayer { it.copy(moves = it.moves.map { move -> move.copy(pp = 0) }) }

        val result = BattleEngine.playTurn(state, Action.UseMove("struggle"), Action.UseMove("tackle"), Unlucky())

        assertEquals(
            listOf(
                Message(MessageKey.NO_PP, SideId.PLAYER),
                MoveUsed(SideId.PLAYER, "struggle"),
                Damage(SideId.RIVAL, 13, 19, DamageSource.MOVE),
                Damage(SideId.PLAYER, 10, 31, DamageSource.RECOIL),
            ),
            result.events.take(4),
        )
    }

    @Test
    fun `the player chooses who comes out after a fainted one, without losing a turn`() {
        val state = BattleEngine.start(listOf(charmander, pokemon(SQUIRTLE, 15, "tackle")), listOf(rattata), TRAINER).state
            .withPlayer { it.copy(hp = 1) }

        val result = state.turn()
        assertEquals(Phase.REPLACING, result.state.phase)
        assertFailsWith<IllegalArgumentException> { result.state.turn() }

        val replaced = BattleEngine.replace(result.state, 1)
        assertEquals(listOf<BattleEvent>(Switched(SideId.PLAYER, 0, 1)), replaced.events)
        assertEquals(Phase.CHOOSING, replaced.state.phase)
    }

    @Test
    fun `the rival sends the next one out at the end of the turn`() {
        val state = BattleEngine.start(listOf(charmander), listOf(rattata, rattata), TRAINER).state.withRival { it.copy(hp = 1) }

        val result = state.turn()

        assertEquals(Switched(SideId.RIVAL, 0, 1), result.events.last())
        assertEquals(listOf(SideId.PLAYER), result.all<MoveUsed>().map { it.side })
        assertEquals(Phase.CHOOSING, result.state.phase)
    }

    @Test
    fun `losing every Pokémon loses the battle without rewards`() {
        val result = battle(charmander, rattata).withPlayer { it.copy(hp = 1) }.turn()

        assertEquals(listOf(Fainted(SideId.PLAYER), Ended(Outcome.LOST)), result.events.takeLast(2))
        assertEquals(Outcome.LOST, result.state.outcome)
        assertTrue(result.all<BattleEvent.Rewards>().isEmpty())
    }

    @Test
    fun `fleeing is only for battles that allow it`() {
        val state = battle(charmander, rattata, BattleRules(OpponentKind.WILD, canFlee = true))

        val result = BattleEngine.playTurn(state, Action.Flee, Action.UseMove("tackle"), Unlucky())

        assertEquals(listOf(Message(MessageKey.FLED, SideId.PLAYER), Ended(Outcome.FLED)), result.events)
        assertFailsWith<IllegalArgumentException> {
            BattleEngine.playTurn(battle(charmander, rattata), Action.Flee, Action.UseMove("tackle"))
        }
    }

    @Test
    fun `impossible actions are refused`() {
        val state = battle(charmander, rattata)
        val tackle = Action.UseMove("tackle")

        assertFailsWith<IllegalArgumentException> { BattleEngine.playTurn(state, Action.UseMove("ember"), tackle) }
        assertFailsWith<IllegalArgumentException> { BattleEngine.playTurn(state, Action.Switch(0), tackle) }
        assertFailsWith<IllegalArgumentException> { BattleEngine.replace(state, 0) }
        assertFailsWith<IllegalArgumentException> { BattleEngine.start(emptyList(), listOf(rattata), TRAINER) }
    }

    @Test
    fun `every battle starts full and without the moves it cannot play`() {
        val state = battle(pokemon(CHARMANDER, 15, "after-you", "scratch"), pokemon(CHARMANDER, 15, "after-you"))

        assertEquals(listOf(BattleMove("scratch", 35, 35)), state.player.current.moves)
        assertTrue(state.rival.current.moves.none { it.id == "after-you" })
        assertEquals(state.player.current.stats.hp, state.player.current.hp)
    }
}
