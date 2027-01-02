package dev.pokegame.idle

import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.Instant
import kotlin.random.Random

/** A pickaxe: what it costs and the chance of each material of [Mine.MATERIALS] with it. */
data class Pickaxe(val id: String, val price: Long, val materials: Map<String, Int>, val odds: List<Int>)

/** A mineral buried under the cells of the rectangle that starts at column [x], row [y]. */
@Serializable
data class Mineral(val itemId: String, val x: Int, val y: Int, val width: Int, val height: Int)

/**
 * The rock of an expedition by rows: the hits each cell still takes to open, what is under it, and
 * how many hits were given of the [maxClicks] that bring the mine down.
 */
@Serializable
data class Board(
    val columns: Int,
    val rows: Int,
    val hardness: List<Int>,
    val minerals: List<Mineral>,
    val clicks: Int,
    val maxClicks: Int,
    /** The cell the ore detector points at: it has a mineral under it; without the detector, none */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val detected: Int? = null,
) {
    val collapsed get() = clicks >= maxClicks

    fun cellsOf(mineral: Mineral): List<Int> = (mineral.y until mineral.y + mineral.height).flatMap { row ->
        (mineral.x until mineral.x + mineral.width).map { row * columns + it }
    }

    /** The minerals with every one of their cells open. */
    fun unearthed(): List<Mineral> = minerals.filter { mineral -> cellsOf(mineral).all { hardness[it] == 0 } }

    /** The cell and the ones above, below, left and right of it that are on the board. */
    fun cross(cell: Int): List<Int> {
        val x = cell % columns
        val y = cell / columns
        return listOf(x to y, x to y - 1, x to y + 1, x - 1 to y, x + 1 to y)
            .filter { (column, row) -> column in 0 until columns && row in 0 until rows }
            .map { (column, row) -> row * columns + column }
    }

    /** The board with the detector pointing at one of the cells that still hide a mineral. */
    fun detect(random: Random): Board =
        copy(detected = minerals.flatMap(::cellsOf).filter { hardness[it] > 0 }.randomOrNull(random))

    /** One hit on [cell], which takes a layer from its cross. */
    fun dig(cell: Int): Board {
        val next = hardness.toMutableList()
        cross(cell).forEach { if (next[it] > 0) next[it]-- }
        return copy(hardness = next, clicks = clicks + 1)
    }
}

/** How the energy of a mine is at a time: it refills [Mine.REGEN] at a time since [since]. */
data class Energy(val amount: Int, val since: Instant)

/** What the upgrades of the shiny token shop change of the mine of a user; by default, nothing. */
data class MineRules(
    val maxEnergy: Int = Mine.MAX_ENERGY,
    val regenPeriod: Duration = Mine.REGEN_PERIOD,
    val spareClicks: Int = Mine.SPARE_CLICKS,
    val detector: Boolean = false,
)

/** The shape of the board: wide for big screens, narrow for phones. */
enum class BoardLayout(val columns: Int, val rows: Int) {
    WIDE(12, 8),
    NARROW(8, 9),
}

/** The rules of the mine. */
object Mine {
    const val MAX_ENERGY = 100
    const val REGEN = 25
    const val COST = 5
    val REGEN_PERIOD: Duration = Duration.ofMinutes(10)

    /** The hits allowed beyond the fewest that unearth everything. */
    const val SPARE_CLICKS = 5

    val MINERALS_PER_EXPEDITION = 1..5

    private const val COPPER = "copper"
    private const val IRON = "iron"
    private const val GOLD = "gold"
    private const val DIAMOND = "diamond"
    private const val FRAGMENT = "resonant-fragment"

    /** From the most to the least common. */
    val MATERIALS: List<String> = listOf(
        COPPER, "tumblestone", IRON, GOLD, "black-tumblestone", "sky-tumblestone", DIAMOND, FRAGMENT,
    )

    /** In the order they are unlocked; each has its odds in the order of [MATERIALS]. */
    val PICKAXES: List<Pickaxe> = listOf(
        Pickaxe("wood", 0, emptyMap(), listOf(46, 46, 5, 1, 1, 1, 0, 0)),
        Pickaxe("copper", 4_500, mapOf(COPPER to 15), listOf(44, 44, 9, 1, 1, 1, 0, 0)),
        Pickaxe("iron", 6_000, mapOf(IRON to 20), listOf(37, 37, 16, 3, 3, 3, 1, 0)),
        Pickaxe("gold", 10_000, mapOf(GOLD to 20), listOf(24, 25, 20, 9, 9, 9, 4, 0)),
        Pickaxe("diamond", 15_000, mapOf(DIAMOND to 25), listOf(5, 5, 35, 15, 15, 15, 10, 0)),
        Pickaxe(
            "fragment",
            30_000,
            mapOf(COPPER to 30, IRON to 30, GOLD to 30, DIAMOND to 30),
            listOf(0, 0, 10, 20, 20, 20, 20, 10),
        ),
    )

    /** How likely each amount of units is, a bell from 3 to 15 with its top at 6, 7 and 8. */
    private val UNIT_WEIGHTS: Map<Int, Int> =
        (3..15).zip(listOf(1, 3, 7, 12, 14, 12, 9, 7, 5, 4, 3, 2, 1)).toMap()

    private fun sizeOf(itemId: String): Pair<Int, Int> = when {
        itemId == COPPER || itemId == IRON -> 3 to 3
        itemId.endsWith("tumblestone") -> 3 to 2
        else -> 2 to 2
    }

    /** The energy at [now]: whole periods since [energy] add up, never past the maximum. */
    fun recharge(energy: Energy, now: Instant, rules: MineRules = MineRules()): Energy {
        val periods = Duration.between(energy.since, now).toMillis() / rules.regenPeriod.toMillis()
        val amount = (energy.amount + periods.coerceAtMost(rules.maxEnergy.toLong()).toInt() * REGEN)
        return if (amount >= rules.maxEnergy) {
            Energy(rules.maxEnergy, now)
        } else {
            Energy(amount, energy.since.plus(rules.regenPeriod.multipliedBy(periods)))
        }
    }

    /** Seconds until the next refill of a recharged [energy], rounded up; 0 when it is full. */
    fun secondsToNext(energy: Energy, now: Instant, rules: MineRules = MineRules()): Int =
        if (energy.amount >= rules.maxEnergy) 0 else Farm.secondsLeft(energy.since.plus(rules.regenPeriod), now)

    fun units(random: Random): Int = weighted(UNIT_WEIGHTS, random)

    private fun <T> weighted(weights: Map<T, Int>, random: Random): T {
        var left = random.nextInt(weights.values.sum())
        return weights.entries.first { entry ->
            left -= entry.value
            left < 0
        }.key
    }

    /** A new board with from 1 to 5 minerals drawn with the odds of [pickaxe]. */
    fun board(pickaxe: Pickaxe, layout: BoardLayout, random: Random, spareClicks: Int = SPARE_CLICKS): Board {
        val odds = MATERIALS.zip(pickaxe.odds).toMap()
        val items = List(MINERALS_PER_EXPEDITION.random(random)) { weighted(odds, random) }
        // A try that leaves one without room is rare, and the next one places them elsewhere
        val minerals = generateSequence { }.firstNotNullOf { place(items, layout, random) }
        val board = Board(
            layout.columns,
            layout.rows,
            List(layout.columns * layout.rows) { random.nextInt(1, 4) },
            minerals,
            0,
            0,
        )
        return board.copy(maxClicks = fewestClicks(board, random) + spareClicks)
    }

    /** The minerals somewhere without overlapping, or null when this try left one without room. */
    private fun place(items: List<String>, layout: BoardLayout, random: Random): List<Mineral>? {
        val placed = mutableListOf<Mineral>()
        for (itemId in items) {
            val (width, height) = sizeOf(itemId)
            val free = (0..layout.rows - height).flatMap { y ->
                (0..layout.columns - width).map { x -> Mineral(itemId, x, y, width, height) }
            }.filter { candidate -> placed.none { overlap(it, candidate) } }
            placed += free.randomOrNull(random) ?: return null
        }
        return placed
    }

    private fun overlap(a: Mineral, b: Mineral) =
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

    /**
     * The hits that unearth every mineral, as few as found: the best of several greedy tries without
     * the hits that turn out to be spare. Finding the true minimum would be too slow.
     */
    fun fewestClicks(board: Board, random: Random, tries: Int = 30): Int {
        val needed = IntArray(board.hardness.size)
        board.minerals.flatMap(board::cellsOf).forEach { needed[it] = board.hardness[it] }
        val crosses = board.hardness.indices.map(board::cross)
        return (1..tries).minOf { greedyClicks(needed, crosses, random) }
    }

    private fun greedyClicks(needed: IntArray, crosses: List<List<Int>>, random: Random): Int {
        val left = needed.copyOf()
        val clicks = mutableListOf<Int>()
        while (left.any { it > 0 }) {
            // How many cells still buried a hit helps with, and then how deep they are
            val scores = crosses.map { cross -> cross.count { left[it] > 0 } * 100 + cross.sumOf { left[it].coerceAtLeast(0) } }
            val best = scores.max()
            val click = scores.indices.filter { scores[it] == best }.random(random)
            clicks += click
            crosses[click].forEach { left[it]-- }
        }
        var count = clicks.size
        for (click in clicks.shuffled(random)) {
            // Spare when every cell of its cross got more hits than it needed
            if (crosses[click].all { needed[it] == 0 || left[it] < 0 }) {
                crosses[click].forEach { left[it]++ }
                count--
            }
        }
        return count
    }
}
