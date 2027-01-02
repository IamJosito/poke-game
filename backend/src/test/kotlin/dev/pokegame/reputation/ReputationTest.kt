package dev.pokegame.reputation

import dev.pokegame.wallet.Rarity
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class ReputationTest {
    private val start = ReputationState(1, 0)

    @Test
    fun `each tier starts at its streak and ends before the next one`() {
        val edges = mapOf(
            0 to 15, 2 to 15, 3 to 20, 5 to 20, 6 to 25, 9 to 25,
            10 to 30, 19 to 30, 20 to 40, 21 to 40, 1000 to 40,
        )

        assertEquals(edges, edges.keys.associateWith { tierMultiplier(it) })
    }

    @Test
    fun `only the win that reaches a tier says so`() {
        val reached = (0..25).filter { battleBoost(it, raised = true).tierUp }

        assertEquals(listOf(3, 6, 10, 20), reached)
        assertTrue((0..25).none { battleBoost(it).tierUp })
        assertEquals(ReputationBoost(20, 3, true), battleBoost(3, raised = true))
    }

    @Test
    fun `a capture takes the greater of its tier and of its own multiplier, up to 5`() {
        val streaks = listOf(1, 2, 3, 9, 10, 19, 20, 30, 31, 35, 40, 400)

        assertEquals(
            listOf(15, 15, 20, 25, 30, 30, 40, 40, 41, 45, 50, 50),
            streaks.map { captureBoost(it).multiplier },
        )
        assertEquals(listOf(3, 6, 10, 20), (1..60).filter { captureBoost(it).tierUp })
        assertTrue((1..60).none { captureBoost(it, raised = false).tierUp })
    }

    @Test
    fun `the points are multiplied at the end and rounded up once`() {
        // 25 * 1.5 = 37.5
        assertEquals(38, capturePoints(Rarity.UNCOMMON, captureBoost(1)))
        assertEquals(50, capturePoints(Rarity.UNCOMMON, captureBoost(3)))
        // 13,25 points: 13,25 * 1,5 = 19,875, where rounding first would have given 21
        assertEquals(20, earnedReputation(53, battleBoost(0), 4))
        assertEquals(60, earnedReputation(40, battleBoost(0)))
        assertEquals(40, earnedReputation(40, null))
        assertEquals(0, earnedReputation(0, battleBoost(20)))
    }

    @Test
    fun `the arcade gives a quarter of the points, rounded up once`() {
        // 10 / 4 * 1.5 = 3.75
        assertEquals(4, arcadePoints(Rarity.COMMON, captureBoost(1)))
        assertEquals(38, arcadePoints(Rarity.LEGENDARY, captureBoost(1)))
        assertEquals(125, arcadePoints(Rarity.LEGENDARY, captureBoost(40)))
    }

    @Test
    fun `a level needs 100 plus 10 per level after the first`() {
        assertEquals(100, pointsToPass(1))
        assertEquals(110, pointsToPass(2))
        assertEquals(210, pointsToPass(12))
        assertEquals(0, pointsToPass(100))
        assertEquals(100, start.next)
    }

    @Test
    fun `points that fill a level go on to the next`() {
        assertEquals(ReputationState(3, 5), addPoints(start, 100 + 110 + 5))
    }

    @Test
    fun `the level goes past 12`() {
        // Level 12 needs 210 points
        assertEquals(ReputationState(13, 40), addPoints(ReputationState(12, 0), 250))
    }

    @Test
    fun `a multiplied win passes several levels at once`() {
        assertEquals(ReputationState(5, 0), addPoints(start, earnedReputation(230, battleBoost(3))))
    }

    @Test
    fun `nothing is kept at the last level`() {
        val after = addPoints(ReputationState(99, 0), 100_000)

        assertEquals(ReputationState(100, 0), after)
        assertEquals(after, addPoints(after, 1000))
        assertEquals(0, after.next)
    }
}
