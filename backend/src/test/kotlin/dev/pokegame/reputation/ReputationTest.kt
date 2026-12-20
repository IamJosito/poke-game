package dev.pokegame.reputation

import dev.pokegame.wallet.Rarity
import kotlin.test.Test
import kotlin.test.assertEquals

class ReputationTest {
    private val start = ReputationState(1, 0)

    @Test
    fun `base points depend on rarity and the streak after the capture`() {
        // The streak counts the current capture: the first one of a streak already has x1.1
        assertEquals(11, capturePoints(Rarity.COMMON, 1))
        assertEquals(28, capturePoints(Rarity.UNCOMMON, 1))
        assertEquals(55, capturePoints(Rarity.RARE, 1))
        assertEquals(110, capturePoints(Rarity.LEGENDARY, 1))
        // ceil(25 * 1.3) = ceil(32.5)
        assertEquals(33, capturePoints(Rarity.UNCOMMON, 3))
    }

    @Test
    fun `the multiplier stops at 5`() {
        assertEquals(50, capturePoints(Rarity.COMMON, 40))
        assertEquals(50, capturePoints(Rarity.COMMON, 400))
        assertEquals(500, capturePoints(Rarity.LEGENDARY, 400))
    }

    @Test
    fun `the arcade gives a quarter of the points, rounded up`() {
        assertEquals(3, arcadePoints(Rarity.COMMON, 1))
        assertEquals(28, arcadePoints(Rarity.LEGENDARY, 1))
        assertEquals(125, arcadePoints(Rarity.LEGENDARY, 40))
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
    fun `nothing is kept at the last level`() {
        val after = addPoints(ReputationState(99, 0), 100_000)

        assertEquals(ReputationState(100, 0), after)
        assertEquals(after, addPoints(after, 1000))
        assertEquals(0, after.next)
    }
}
