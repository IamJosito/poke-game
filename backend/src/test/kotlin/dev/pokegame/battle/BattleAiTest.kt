package dev.pokegame.battle

import kotlin.test.Test
import kotlin.test.assertEquals

class BattleAiTest {
    private fun state(difficulty: Difficulty, vararg moves: String, player: Int = BULBASAUR) = battle(
        pokemon(player, 30, "tackle"),
        pokemon(CHARMANDER, 30, *moves),
        BattleRules(OpponentKind.TRAINER, difficulty),
    )

    private fun choice(state: BattleState, lucky: Boolean = false) =
        BattleAi.action(state, if (lucky) Lucky() else Unlucky())

    @Test
    fun `an easy rival picks any move`() {
        assertEquals(Action.UseMove("ember"), choice(state(Difficulty.EASY, "scratch", "ember"), lucky = false))
        assertEquals(Action.UseMove("scratch"), choice(state(Difficulty.EASY, "scratch", "ember"), lucky = true))
    }

    @Test
    fun `a normal one mostly picks the move that hurts most`() {
        val state = state(Difficulty.NORMAL, "ember", "scratch")

        assertEquals(Action.UseMove("ember"), choice(state))
        assertEquals(Action.UseMove("ember"), choice(state, lucky = true))
    }

    @Test
    fun `a hard one finishes with priority when it can`() {
        val state = state(Difficulty.HARD, "ember", "quick-attack").withPlayer { it.copy(hp = 1) }

        assertEquals(Action.UseMove("quick-attack"), choice(state))
    }

    @Test
    fun `a hard one uses statuses while it is healthy`() {
        val state = state(Difficulty.HARD, "ember", "will-o-wisp", player = RATTATA)

        assertEquals(Action.UseMove("will-o-wisp"), choice(state, lucky = true))
        assertEquals(Action.UseMove("ember"), choice(state))
    }

    @Test
    fun `without PP it struggles`() {
        val state = state(Difficulty.HARD, "ember").withRival { it.copy(moves = it.moves.map { m -> m.copy(pp = 0) }) }

        assertEquals(Action.UseMove("struggle"), choice(state))
    }

    @Test
    fun `a leader switches out of a bad matchup`() {
        val state = BattleEngine.start(
            listOf(pokemon(SQUIRTLE, 30, "water-gun")),
            listOf(pokemon(CHARMANDER, 30, "scratch"), pokemon(PIKACHU, 30, "thunder-shock")),
            BattleRules(OpponentKind.LEADER, Difficulty.BOSS),
        ).state

        assertEquals(Action.Switch(1), choice(state))
        assertEquals(Action.UseMove("thunder-shock"), choice(state.copy(rival = state.rival.copy(active = 1))))
    }

    @Test
    fun `after a fainted one comes the next, or the best one in harder battles`() {
        fun replacement(difficulty: Difficulty) = BattleAi.replacement(
            BattleEngine.start(
                listOf(pokemon(SQUIRTLE, 30, "water-gun")),
                listOf(
                    pokemon(RATTATA, 30, "tackle"),
                    pokemon(CHARMANDER, 30, "ember"),
                    pokemon(PIKACHU, 30, "thunder-shock"),
                ),
                BattleRules(OpponentKind.TRAINER, difficulty),
            ).state,
        )

        assertEquals(1, replacement(Difficulty.NORMAL))
        assertEquals(2, replacement(Difficulty.HARD))
    }
}
