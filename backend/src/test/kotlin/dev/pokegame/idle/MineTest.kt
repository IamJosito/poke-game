package dev.pokegame.idle

import java.time.Duration
import java.time.Instant
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class MineTest {
    private val start = Instant.parse("2026-12-07T10:00:00Z")

    private fun board(hardness: Int = 3, minerals: List<Mineral> = listOf(Mineral("gold", 0, 0, 2, 2))) =
        Board(4, 3, List(12) { hardness }, minerals, 0, 10)

    @Test
    fun `every pickaxe has odds that add up to a hundred`() {
        assertEquals(List(6) { 100 }, Mine.PICKAXES.map { it.odds.sum() })
        assertEquals(List(6) { Mine.MATERIALS.size }, Mine.PICKAXES.map { it.odds.size })
        assertEquals(listOf("wood", "copper", "iron", "gold", "diamond", "fragment"), Mine.PICKAXES.map { it.id })
    }

    @Test
    fun `each pickaxe only buries what it can find`() {
        val random = Random(1)
        for (pickaxe in Mine.PICKAXES) {
            val possible = Mine.MATERIALS.zip(pickaxe.odds).filter { it.second > 0 }.map { it.first }.toSet()
            val found = (1..300).flatMap { Mine.board(pickaxe, BoardLayout.WIDE, random).minerals }.map { it.itemId }
            assertEquals(possible, found.toSet(), pickaxe.id)
        }
    }

    @Test
    fun `boards bury from one to five minerals inside them without overlapping`() {
        val random = Random(2)
        for (layout in BoardLayout.entries) {
            val boards = (1..200).map { Mine.board(Mine.PICKAXES[0], layout, random) }
            assertEquals(Mine.MINERALS_PER_EXPEDITION.toSet(), boards.map { it.minerals.size }.toSet())
            for (board in boards) {
                assertEquals(layout.columns * layout.rows, board.hardness.size)
                assertTrue(board.hardness.all { it in 1..3 })
                assertTrue(board.minerals.all { it.x + it.width <= layout.columns && it.y + it.height <= layout.rows })
                val cells = board.minerals.flatMap(board::cellsOf)
                assertEquals(cells.size, cells.toSet().size)
                assertEquals(0, board.clicks)
            }
        }
    }

    @Test
    fun `a hit takes a layer from the cross of the cell, without leaving the board`() {
        assertEquals(listOf(5, 1, 9, 4, 6), board().cross(5))
        assertEquals(listOf(0, 4, 1), board().cross(0))
        assertEquals(listOf(11, 7, 10), board().cross(11))

        val dug = board(hardness = 1).dig(0).dig(0)

        assertEquals(listOf(0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1), dug.hardness)
        assertEquals(2, dug.clicks)
        assertEquals(emptyList(), dug.unearthed())
        assertEquals(dug.minerals, dug.dig(5).unearthed())
    }

    @Test
    fun `the mine collapses at the last hit`() {
        val board = board().copy(maxClicks = 2)

        assertEquals(false, board.dig(0).collapsed)
        assertEquals(true, board.dig(0).dig(0).collapsed)
    }

    @Test
    fun `the fewest clicks unearth a mineral of the size of a cross`() {
        // A single cell under one layer takes one hit, and under three takes three
        val one = listOf(Mineral("gold", 0, 0, 1, 1))

        assertEquals(1, Mine.fewestClicks(board(1, one), Random(3)))
        assertEquals(3, Mine.fewestClicks(board(3, one), Random(3)))
        assertEquals(2, Mine.fewestClicks(board(1), Random(3)))
    }

    @Test
    fun `the limit is five hits over what it takes`() {
        val board = Mine.board(Mine.PICKAXES[0], BoardLayout.WIDE, Random(4))

        val spare = board.maxClicks - Mine.fewestClicks(board, Random(5), tries = 200)

        assertTrue(spare in 3..7, "$spare")
    }

    @Test
    fun `units go from 3 to 15, mostly around 6 to 8`() {
        val random = Random(6)
        val drawn = List(20_000) { Mine.units(random) }.groupingBy { it }.eachCount()

        assertEquals((3..15).toSet(), drawn.keys)
        assertTrue((6..8).sumOf { drawn.getValue(it) } > 8_000)
        assertTrue(drawn.getValue(3) + drawn.getValue(15) < 700)
    }

    @Test
    fun `energy comes back 25 at a time, up to 100`() {
        val energy = Energy(20, start)

        assertEquals(Energy(20, start), Mine.recharge(energy, start.plusSeconds(599)))
        assertEquals(Energy(45, start.plusSeconds(600)), Mine.recharge(energy, start.plusSeconds(700)))
        assertEquals(Energy(95, start.plusSeconds(1800)), Mine.recharge(energy, start.plusSeconds(1800)))
        val full = start.plus(Duration.ofDays(400))
        assertEquals(Energy(100, full), Mine.recharge(energy, full))
        assertEquals(500, Mine.secondsToNext(Energy(20, start), start.plusSeconds(100)))
        assertEquals(0, Mine.secondsToNext(Energy(100, start), start))
    }
}
