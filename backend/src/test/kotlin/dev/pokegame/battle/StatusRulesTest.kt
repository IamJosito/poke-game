package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.test.assertNull
import kotlin.test.assertTrue

class StatusRulesTest {
    /** A Charmander with [move] against a Rattata that only splashes */
    private fun state(move: String = "splash", target: Int = RATTATA) =
        battle(pokemon(CHARMANDER, 30, move), pokemon(target, 30, "splash"))

    private fun burdened(status: Status, turns: Int = 0) =
        state().withPlayer { it.copy(status = status, statusTurns = turns) }

    private fun TurnResult.moved(side: SideId) = all<MoveUsed>().any { it.side == side }

    private fun TurnResult.lost() = all<Damage>().single { it.side == SideId.PLAYER }.amount

    @Test
    fun `status moves give their status`() {
        val expected = mapOf(
            "will-o-wisp" to Status.BURN,
            "thunder-wave" to Status.PARALYSIS,
            "hypnosis" to Status.SLEEP,
            "poison-powder" to Status.POISON,
            "toxic" to Status.BAD_POISON,
            "confuse-ray" to Status.CONFUSION,
        )
        for ((move, status) in expected) {
            val applied = state(move).turn(Lucky()).all<StatusApplied>()
            assertEquals(listOf(StatusApplied(SideId.RIVAL, status)), applied, move)
        }
    }

    @Test
    fun `some types cannot take some statuses`() {
        assertTrue(Message(MessageKey.FAILED, SideId.PLAYER) in state("will-o-wisp", CHARMANDER).turn(Lucky()).events)
        assertTrue(Message(MessageKey.NO_EFFECT, SideId.RIVAL) in state("thunder-wave", GEODUDE).turn(Lucky()).events)
        assertNull(state("toxic", GASTLY).turn(Lucky()).state.rival.current.status)
    }

    @Test
    fun `a second status or confusion does not stick`() {
        val burnt = state("hypnosis").withRival { it.copy(status = Status.BURN) }.turn(Lucky())
        val confused = state("confuse-ray").withRival { it.copy(confusion = 3) }.turn()

        assertTrue(burnt.all<StatusApplied>().isEmpty())
        assertTrue(confused.all<StatusApplied>().isEmpty())
    }

    @Test
    fun `burn and poison take their share at the end of the turn`() {
        val max = state().player.current.stats.hp

        assertEquals(max / 16, burdened(Status.BURN).turn().lost())
        assertEquals(max / 8, burdened(Status.POISON).turn().lost())

        val first = burdened(Status.BAD_POISON).turn()
        assertEquals(max / 16, first.lost())
        assertEquals(max * 2 / 16, first.state.turn().lost())
    }

    @Test
    fun `sleep stops it until it wakes up`() {
        val asleep = burdened(Status.SLEEP, turns = 2).turn()
        assertTrue(Message(MessageKey.ASLEEP, SideId.PLAYER) in asleep.events)
        assertTrue(!asleep.moved(SideId.PLAYER))

        val awake = asleep.state.turn()
        assertTrue(StatusCured(SideId.PLAYER, Status.SLEEP) in awake.events)
        assertTrue(awake.moved(SideId.PLAYER))
    }

    @Test
    fun `a frozen one only moves when it thaws`() {
        assertTrue(Message(MessageKey.FROZEN, SideId.PLAYER) in burdened(Status.FREEZE).turn().events)
        assertTrue(burdened(Status.FREEZE).turn(Lucky()).moved(SideId.PLAYER))
    }

    @Test
    fun `fire thaws the one it hits`() {
        val result = state("ember").withRival { it.copy(status = Status.FREEZE) }.turn()

        assertTrue(StatusCured(SideId.RIVAL, Status.FREEZE) in result.events)
    }

    @Test
    fun `paralysis halves the speed and may stop it`() {
        val paralysed = burdened(Status.PARALYSIS)

        assertEquals(paralysed.player.current.stats.speed / 2, paralysed.player.current.speed())
        assertTrue(Message(MessageKey.PARALYZED, SideId.PLAYER) in paralysed.turn(Lucky()).events)
        assertTrue(paralysed.turn().moved(SideId.PLAYER))
    }

    @Test
    fun `a confused one may hurt itself until it gets over it`() {
        val confused = state().withPlayer { it.copy(confusion = 2) }

        val hurt = confused.turn(Lucky())
        assertTrue(Message(MessageKey.HURT_ITSELF, SideId.PLAYER) in hurt.events)
        assertEquals(DamageSource.CONFUSION, hurt.all<Damage>().single().source)
        assertTrue(confused.turn().moved(SideId.PLAYER))

        val over = hurt.state.turn()
        assertTrue(StatusCured(SideId.PLAYER, Status.CONFUSION) in over.events)
    }

    @Test
    fun `Flame Wheel and Flare Blitz thaw who uses them`() {
        for (move in listOf("flame-wheel", "flare-blitz")) {
            val turn = battle(pokemon(CHARMANDER, 50, move), pokemon(RATTATA, 50, "splash"))
                .withPlayer { it.copy(status = Status.FREEZE) }.turn()
            assertTrue(BattleEvent.StatusCured(SideId.PLAYER, Status.FREEZE) in turn.events, move)
            assertTrue(turn.all<BattleEvent.Damage>().any { it.side == SideId.RIVAL }, move)
        }
        val ember = battle(pokemon(CHARMANDER, 50, "ember"), pokemon(RATTATA, 50, "splash")).withPlayer { it.copy(status = Status.FREEZE) }.turn()
        assertEquals(Status.FREEZE, ember.state.player.current.status)
    }
}
