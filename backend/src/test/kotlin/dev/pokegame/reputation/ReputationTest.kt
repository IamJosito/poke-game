package dev.pokegame.reputation

import dev.pokegame.wallet.Rarity
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class ReputationTest {
    private val start = stateOf(1, 0, 0, 0)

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
        val after = addPoints(start, 100 + 110 + 5, medals = 0)

        assertEquals(3, after.level)
        assertEquals(5, after.points)
        assertEquals(0, after.saved)
        assertFalse(after.locked)
    }

    @Test
    fun `the cap is 12 levels per medal plus one`() {
        assertEquals(12, levelCap(0))
        assertEquals(24, levelCap(1))
        assertEquals(100, levelCap(8))
        assertEquals(100, levelCap(20))
    }

    @Test
    fun `at the cap the level stays and 75 percent of the points are saved`() {
        val atCap = stateOf(12, 0, 0, 0)

        assertTrue(atCap.locked)
        val after = addPoints(atCap, 101, medals = 0)

        assertEquals(12, after.level)
        assertEquals(0, after.points)
        assertEquals(75, after.saved)
        assertTrue(after.locked)
    }

    @Test
    fun `reaching the cap keeps the rest of the points as saved`() {
        // Level 11 needs 200 points; the 40 left are over the cap
        val almost = stateOf(11, 0, 0, 0)

        val after = addPoints(almost, 200 + 40, medals = 0)

        assertEquals(12, after.level)
        assertEquals(30, after.saved)
        assertTrue(after.locked)
    }

    @Test
    fun `saved points are applied when a medal moves the cap`() {
        val waiting = stateOf(12, 0, 300, 0)

        val after = applySaved(waiting, medals = 1)

        // 300 - 210 to pass level 12, 90 left inside level 13
        assertEquals(13, after.level)
        assertEquals(90, after.points)
        assertEquals(0, after.saved)
        assertFalse(after.locked)
    }

    @Test
    fun `saved points that still do not fit stay whole`() {
        val after = applySaved(stateOf(12, 0, 200, 0), medals = 0)

        assertEquals(200, after.saved)
        assertEquals(12, after.level)
    }

    @Test
    fun `nothing is kept at the last level`() {
        val after = addPoints(stateOf(100, 0, 0, 8), 1000, medals = 8)

        assertEquals(100, after.level)
        assertEquals(0, after.saved)
        assertFalse(after.locked)
        assertEquals(0, after.next)
    }
}
