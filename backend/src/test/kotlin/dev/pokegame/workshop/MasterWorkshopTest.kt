package dev.pokegame.workshop

import dev.pokegame.support.FixedRandom
import dev.pokegame.support.buyUpgrade
import dev.pokegame.support.describe
import dev.pokegame.support.giveItem
import dev.pokegame.support.items
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.server.testing.ApplicationTestBuilder
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals

private val GRID = listOf(null, "red", null, "red", "copper", "red", null, "red", null)

/** The master workshop of the shiny token shop: some crafts spend nothing. Ash is user 1. */
class MasterWorkshopTest {
    private fun grid(quantity: Int) = GRID.joinToString(",", "[", "]") { item ->
        item?.let {
            val id = if (it == "red") "red-apricorn" else it
            """{"itemId":"$id","quantity":$quantity}"""
        } ?: "null"
    }

    @Test
    fun `a free craft spends nothing and gives its balls`() {
        val luck = FixedRandom()
        withApi(random = luck) { db ->
            val ash = registerAndGetToken("ash")
            buyUpgrade(ash, db, "master-workshop")
            db.giveItem("red-apricorn", 8)
            db.giveItem("copper", 2)

            // 24 is the last of the 25 of 100 that are free
            luck.value = 24
            assertEquals("""200 {"ballId":"poke-ball","crafts":2,"units":8,"total":8,"free":2}""", craft(ash, grid(2)))
            assertEquals("copper 2, poke-ball 8, red-apricorn 8", db.items())

            luck.value = 25
            assertEquals("""200 {"ballId":"poke-ball","crafts":2,"units":8,"total":16}""", craft(ash, grid(2)))
            assertEquals("poke-ball 16", db.items())
        }
    }

    @Test
    fun `each of several crafts draws on its own`() {
        val items = mapOf("red-apricorn" to 40, "copper" to 10)
        val grid = GRID.map { item -> item?.let { GridSlot(if (it == "red") "red-apricorn" else it, 10) } }

        val result = Workshop.craft(items, listOf("poke-ball"), grid, freePercent = 25, random = Random(3)) as CraftResult.Crafted

        val luck = Random(3)
        val free = (1..10).count { luck.nextInt(100) < 25 }
        assertEquals(free, result.free)
        assertEquals(free, result.items["copper"])
        assertEquals(4 * free, result.items["red-apricorn"])
    }

    @Test
    fun `the materials of every craft have to be there`() = withApi(random = FixedRandom()) { db ->
        val ash = registerAndGetToken("ash")
        buyUpgrade(ash, db, "master-workshop")
        db.giveItem("red-apricorn", 7)
        db.giveItem("copper", 2)

        assertEquals("""400 {"error":"there are not that many materials"}""", craft(ash, grid(2)))
    }

    @Test
    fun `without it every craft spends its materials`() = withApi(random = FixedRandom()) { db ->
        val ash = registerAndGetToken("ash")
        db.giveItem("red-apricorn", 4)
        db.giveItem("copper", 1)

        assertEquals("""200 {"ballId":"poke-ball","crafts":1,"units":4,"total":4}""", craft(ash, grid(1)))
        assertEquals("poke-ball 4", db.items())
    }

    private suspend fun ApplicationTestBuilder.craft(token: String, grid: String) =
        postJson("/api/workshop/craft", """{"grid":$grid}""", token).describe()
}
