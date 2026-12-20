package dev.pokegame.battle

import dev.pokegame.captures.newPokemon
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class BattleRivalsTest {
    private val random = Random(7)

    private fun team(level: Int, size: Int = 6) = List(size) { newPokemon(25, false, level, random) }

    @Test
    fun `the story difficulty rises with the level, the reputation and the streak`() {
        assertEquals(Difficulty.EASY, storyDifficulty(5, 0, 0))
        assertEquals(Difficulty.NORMAL, storyDifficulty(10, 0, 0))
        assertEquals(Difficulty.NORMAL, storyDifficulty(5, 100, 0))
        assertEquals(Difficulty.HARD, storyDifficulty(5, 0, 15))
        assertEquals(Difficulty.VERY_HARD, storyDifficulty(30, 50, 10))
        assertEquals(Difficulty.VERY_HARD, storyDifficulty(100, 500, 100))
    }

    @Test
    fun `the arcade difficulty only depends on the level`() {
        assertEquals(Difficulty.EASY, arcadeDifficulty(14))
        assertEquals(Difficulty.NORMAL, arcadeDifficulty(15))
        assertEquals(Difficulty.HARD, arcadeDifficulty(30))
        assertEquals(Difficulty.VERY_HARD, arcadeDifficulty(50))

        val plain = rivalFor(BattleMode.ARCADE, team(20), 0, 0, random)
        val famous = rivalFor(BattleMode.ARCADE, team(20), 500, 50, random)
        assertEquals(plain.rules, famous.rules)
    }

    @Test
    fun `a story rival is a trainer of the tier with at most the size of the team`() {
        val easy = rivalFor(BattleMode.STORY, team(5, 6), 0, 0, random)
        assertEquals(TrainerCategory.YOUNGSTER, easy.rules.trainer)
        assertEquals(OpponentKind.TRAINER, easy.rules.opponent)
        assertEquals(2, easy.team.size)
        assertFalse(easy.rules.canFlee)

        val small = rivalFor(BattleMode.STORY, team(40, 1), 0, 0, random)
        assertEquals(1, small.team.size)
        assertEquals(TrainerCategory.VETERAN, small.rules.trainer)
        assertEquals(Difficulty.VERY_HARD, small.rules.difficulty)

        val big = rivalFor(BattleMode.STORY, team(40, 6), 200, 10, random)
        assertEquals(6, big.team.size)
        // 40 + 200 / 20 + 10 / 5
        assertTrue(big.team.all { it.level == 52 })
    }

    @Test
    fun `an arcade rival is one wild Pokémon that can be fled`() {
        val rival = rivalFor(BattleMode.ARCADE, team(20), 0, 0, random)

        assertEquals(1, rival.team.size)
        assertEquals(OpponentKind.WILD, rival.rules.opponent)
        assertEquals(null, rival.rules.trainer)
        assertTrue(rival.rules.canFlee)
    }
}
