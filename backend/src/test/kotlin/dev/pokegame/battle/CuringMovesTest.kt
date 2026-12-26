package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.captures.NewPokemon
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class CuringMovesTest : DuelTest() {
    private fun BattleState.mine(change: (Combatant) -> Combatant) = withPlayer(change)
    private fun BattleState.theirs(change: (Combatant) -> Combatant) = withRival(change)
    private fun healing(move: String) = duel(plain(charizard, move, "splash"), plain(SNORLAX, "splash"))

    @Test
    fun `Floral Healing heals who is in front, and more on Grassy Terrain`() {
        val state = healing("floral-healing").theirs { it.copy(hp = 1) }
        val max = state.rival.current.stats.hp
        assertEquals(1 + (max + 1) / 2, state.play("floral-healing").theirs.hp)
        val grassy = state.copy(terrain = TerrainState(Terrain.GRASSY, 5)).play("floral-healing")
        assertEquals(max * 2 / 3, grassy.all<Heal>().first().amount)
        assertTrue(healing("floral-healing").play("floral-healing").failed())
        assertTrue(state.theirs { it.copy(substitute = 20) }.play("floral-healing").failed())
    }

    @Test
    fun `Shore Up heals half, and two thirds in a sandstorm`() {
        val state = healing("shore-up").mine { it.copy(hp = 1) }
        val max = state.player.current.stats.hp
        assertEquals(max / 2, state.play("shore-up").all<Heal>().single().amount)
        val storm = state.copy(weather = WeatherState(Weather.SANDSTORM, 5)).play("shore-up")
        assertEquals(max * 2 / 3, storm.all<Heal>().single().amount)
        assertTrue(healing("shore-up").play("shore-up").failed())
        assertTrue(state.mine { it.copy(healBlock = 3) }.blockOf(me, "shore-up")?.reason == BlockReason.HEALING)
    }

    @Test
    fun `Jungle Healing and Lunar Blessing heal a quarter and cure their user`() {
        for (move in listOf("jungle-healing", "lunar-blessing")) {
            val state = healing(move)
            val max = state.player.current.stats.hp
            val turn = state.mine { it.copy(hp = 1, status = Status.BURN) }.play(move)
            assertEquals((max + 1) / 4, turn.all<Heal>().single().amount)
            assertEquals(StatusCured(me, Status.BURN), turn.all<StatusCured>().single())
            // Either of the two is enough
            assertFalse(state.mine { it.copy(status = Status.BURN) }.play(move).failed(), move)
            assertFalse(state.mine { it.copy(hp = 1) }.play(move).failed(), move)
            assertTrue(state.play(move).failed(), move)
        }
    }

    @Test
    fun `Heal Bell cures the whole team but for the Soundproof ones that do not ring it`() {
        fun team(first: String) = teams(
            listOf(able(first, charizard, "heal-bell"), able("soundproof", RATTATA), plain(SNORLAX), plain(GEODUDE)),
            listOf(plain(SNORLAX, "splash")),
        ).run {
            copy(player = player.copy(members = player.members.mapIndexed { index, it ->
                if (index == 3) it.copy(hp = 0) else it.copy(status = Status.POISON)
            }))
        }
        for (ability in listOf(NO_ABILITY, "soundproof")) {
            val turn = team(ability).play("heal-bell")
            assertEquals(listOf(null, Status.POISON, null, null), turn.state.player.members.map { it.status })
            assertTrue(MessageKey.HEAL_BELL in turn.told(me))
        }
        assertTrue(duel(plain(charizard, "heal-bell")).play("heal-bell").failed())
        val hoarse = team(NO_ABILITY).mine { it.copy(silenced = 2) }
        assertEquals(BlockReason.SILENCED, hoarse.blockOf(me, "heal-bell")?.reason)
    }

    @Test
    fun `Psycho Shift gives its status to who is in front, if it can take it`() {
        fun state(id: Int = SNORLAX, ability: String = NO_ABILITY, status: Status? = Status.BAD_POISON) =
            duel(plain(charizard, "psycho-shift"), able(ability, id, "splash")).mine { it.copy(status = status, statusTurns = 3) }
        val turn = state().play("psycho-shift")
        assertEquals(StatusApplied(foe, Status.BAD_POISON), turn.all<StatusApplied>().single())
        assertNull(turn.mine.status)
        for (kept in listOf(
            state(GASTLY), // Poison
            state(ability = "immunity"),
            state().theirs { it.copy(status = Status.BURN) },
            state().theirs { it.copy(substitute = 20) },
            state().copy(sides = mapOf(foe to SideState(barriers = mapOf(Barrier.SAFEGUARD to 5)))),
        )) {
            assertEquals(Status.BAD_POISON, kept.play("psycho-shift").mine.status)
        }
        assertTrue(state(status = null).play("psycho-shift").failed())
    }

    @Test
    fun `Purify heals its user only by curing who is in front`() {
        val state = healing("purify").mine { it.copy(hp = 1) }
        val max = state.player.current.stats.hp
        val turn = state.theirs { it.copy(status = Status.SLEEP, statusTurns = 3) }.play("purify")
        assertNull(turn.theirs.status)
        assertEquals(1 + (max + 1) / 2, turn.mine.hp)
        val none = state.play("purify")
        assertTrue(none.failed())
        assertEquals(1, none.mine.hp)
    }

    @Test
    fun `Refresh cures its user of burns, paralysis and poison, and of nothing else`() {
        val state = healing("refresh")
        for (status in listOf(Status.BURN, Status.PARALYSIS, Status.POISON, Status.BAD_POISON)) {
            assertNull(state.mine { it.copy(status = status) }.play("refresh").mine.status)
        }
        assertTrue(state.play("refresh").failed())
        // It would have to be used in its sleep
        val asleep = duel(plain(charizard, "sleep-talk", "refresh")).mine { it.copy(status = Status.SLEEP, statusTurns = 3) }
        assertEquals(Status.SLEEP, asleep.play("sleep-talk").mine.status)
    }

    private fun choices(rival: NewPokemon, change: (BattleState) -> BattleState): Set<String> {
        val state = change(teams(listOf(plain(SNORLAX, "tackle")), listOf(rival), TRAINER.copy(difficulty = Difficulty.HARD)))
        return (0..60).map { (BattleAi.action(state, Random(it)) as Action.UseMove).move }.toSet()
    }

    @Test
    fun `the rival heals and cures itself when it needs it, and never the player`() {
        fun with(move: String, change: (BattleState) -> BattleState) = move in choices(plain(charizard, move, "tackle"), change)
        for (move in listOf("shore-up", "jungle-healing", "lunar-blessing")) {
            assertTrue(with(move) { state -> state.theirs { it.copy(hp = 20) } }, move)
            assertFalse(with(move) { it }, move)
        }
        for (move in listOf("refresh", "heal-bell", "psycho-shift", "jungle-healing")) {
            assertTrue(with(move) { state -> state.theirs { it.copy(status = Status.BURN) } }, move)
            assertFalse(with(move) { it }, move)
        }
        assertFalse(with("psycho-shift") { state -> state.theirs { it.copy(status = Status.BURN) }.mine { it.copy(status = Status.POISON) } })
        assertFalse(with("floral-healing") { state -> state.mine { it.copy(hp = 20) } })
        assertFalse(with("purify") { state -> state.theirs { it.copy(hp = 20) } })
        assertTrue(with("purify") { state -> state.theirs { it.copy(hp = 20) }.mine { it.copy(status = Status.BURN) } })
    }
}
