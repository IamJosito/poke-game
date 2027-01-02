package dev.pokegame.reputation

import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

/** How far from its budget a normal reward may be, as quantities are whole units */
private const val TOLERANCE = 2

class RewardTableTest {
    private val table = RewardTable.load()

    @Test
    fun `the budget follows the formula`() {
        val levels = listOf(1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100)

        assertEquals(listOf(8, 15, 24, 35, 47, 62, 77, 94, 113, 134, 156), levels.map(::rewardBudget))
    }

    @Test
    fun `every normal reward keeps its budget`() {
        for (level in table.levels.dropLast(1)) {
            val reward = checkNotNull(level.reward) { "level ${level.level} has no normal reward" }
            assertTrue(reward.money % table.pokedollarsPerPoint == 0L, "money of level ${level.level}")
            val points = reward.items.sumOf { table.items.getValue(it.id).points * it.quantity } +
                (reward.money / table.pokedollarsPerPoint).toInt() + reward.shinyTokens * table.shinyToken.points
            val budget = rewardBudget(level.level)
            assertTrue(abs(points - budget) <= TOLERANCE, "level ${level.level}: $points points of $budget")
        }
    }

    @Test
    fun `no reward gives what is still locked`() {
        for (level in table.levels) {
            val total = level.total
            total.items.filterNot { it.id == "rare-candy" }.forEach {
                assertTrue(table.items.getValue(it.id).from <= level.level, "${it.id} at level ${level.level}")
            }
            if (total.money > 0) assertTrue(level.level >= table.moneyFrom, "money at level ${level.level}")
            if (total.shinyTokens > 0) assertTrue(level.level >= table.shinyToken.from, "tokens at ${level.level}")
            if (level.level < 100) assertTrue(total.pokemon.isEmpty(), "Pokémon at level ${level.level}")
        }
    }

    @Test
    fun `every tenth level has an extra and the last one only the five shiny legendaries`() {
        assertEquals((10..100 step 10).toList(), table.levels.filter { it.milestone != null }.map { it.level })
        val last = checkNotNull(table.level(100))
        assertEquals(null, last.reward)
        assertEquals(
            RewardPackage(
                listOf(RewardItem("rare-candy", 3)),
                pokemon = listOf(151, 150, 144, 145, 146).map { RewardPokemon(it, true, 100) },
            ),
            last.total,
        )
    }

    @Test
    fun `the levels ending in 5 give a Rare Candy and those ending in 0 three, 40 in all`() {
        assertEquals(
            (5..100 step 5).associateWith { if (it % 10 == 0) 3 else 1 },
            table.levels.filter { it.candies > 0 }.associate { it.level to it.candies },
        )
        assertEquals(40, table.levels.sumOf { it.candies })
    }

    @Test
    fun `both parts of a level are joined in one`() {
        val level = RewardLevel(
            10,
            RewardPackage(listOf(RewardItem("poke-ball", 2)), money = 50),
            RewardPackage(listOf(RewardItem("poke-ball", 3), RewardItem("heal-ball", 1)), shinyTokens = 1),
        )

        assertEquals(
            RewardPackage(listOf(RewardItem("poke-ball", 5), RewardItem("heal-ball", 1)), money = 50, shinyTokens = 1),
            level.total,
        )
    }

    @Test
    fun `a table that is wrong is rejected`() {
        val good = """{"items":[{"id":"poke-ball","quantity":1}]}"""

        fun parse(first: String, count: Int = 100) = RewardTable.parse(
            (1..count).joinToString(
                ",",
                """{"pokedollarsPerPoint":50,"moneyFrom":51,"shinyToken":{"points":40,"from":51},"items":{},"levels":[""",
                "]}",
            ) { """{"level":$it,"reward":${if (it == 1) first else good}}""" },
        )

        assertEquals(100, parse(good).levels.size)
        assertFailsWith<IllegalArgumentException> { parse(good, count = 99) }
        listOf(
            "{}",
            """{"items":[{"id":"potion","quantity":1}]}""",
            """{"items":[{"id":"poke-ball","quantity":0}]}""",
            """{"money":-1}""",
            """{"pokemon":[{"id":999,"shiny":true,"level":100}]}""",
        ).forEach { wrong -> assertFailsWith<IllegalArgumentException>(wrong) { parse(wrong) } }
    }
}
