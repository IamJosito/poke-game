package dev.pokegame.workshop

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class WorkshopRoutesTest {
    private val noRecipe = """422 {"error":"nothing can be crafted like that"}"""

    @Test
    fun `the workshop needs a session`() = withApi {
        val expected = """401 {"error":"login required"}"""

        assertEquals(expected, client.get("/api/workshop").describe())
        assertEquals(expected, craft(null, pokeBallGrid()))
        assertEquals(expected, unlock(null, "great-ball"))
    }

    @Test
    fun `the workshop lists the materials and recipe items there are some of`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")

        assertEquals("""200 {"materials":[],"recipeItems":[],"unlockedRecipes":["poke-ball"]}""", workshop(ash))

        give(dataSource, "copper", 2)
        give(dataSource, "red-apricorn", 7)
        give(dataSource, "iron", 0)
        give(dataSource, "recipe-great-ball", 1)
        give(dataSource, "poke-ball", 5)
        give(dataSource, "pecha-berry", 1)

        assertEquals(
            """200 {"materials":[{"itemId":"red-apricorn","quantity":7},{"itemId":"copper","quantity":2}],""" +
                """"recipeItems":[{"itemId":"recipe-great-ball","quantity":1}],"unlockedRecipes":["poke-ball"]}""",
            workshop(ash),
        )
    }

    @Test
    fun `a recipe item unlocks its recipe once`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        val notFound = """404 {"error":"there is no item of that recipe"}"""
        val already = """409 {"error":"that recipe is already unlocked"}"""

        assertEquals(notFound, unlock(ash, "great-ball"))
        assertEquals(notFound, unlock(ash, "cherish-ball"))
        assertEquals(notFound, unlock(ash, "no-such-ball"))

        give(dataSource, "recipe-great-ball", 2)
        give(dataSource, "recipe-poke-ball", 1)

        assertEquals("""200 {"unlockedRecipes":["great-ball","poke-ball"]}""", unlock(ash, "great-ball"))
        // Neither the second one nor the one of the starting recipe is spent
        assertEquals(already, unlock(ash, "great-ball"))
        assertEquals(already, unlock(ash, "poke-ball"))
        assertEquals("recipe-great-ball 1, recipe-poke-ball 1", inventory(dataSource))
    }

    @Test
    fun `crafting spends one unit of each slot and adds the balls`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        give(dataSource, "red-apricorn", 10)
        give(dataSource, "copper", 3)
        give(dataSource, "poke-ball", 2)

        assertEquals("""200 {"ballId":"poke-ball","crafts":1,"units":4,"total":6}""", craft(ash, pokeBallGrid()))
        assertEquals("copper 2, poke-ball 6, red-apricorn 6", inventory(dataSource))
    }

    @Test
    fun `a batch crafts as many times as the slot with the fewest units`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        give(dataSource, "red-apricorn", 20)
        give(dataSource, "copper", 5)
        val grid = grid(null, slot("red-apricorn", 5), null, slot("red-apricorn", 3), slot("copper", 5), slot("red-apricorn", 4), null, slot("red-apricorn", 6), null)

        assertEquals("""200 {"ballId":"poke-ball","crafts":3,"units":12,"total":12}""", craft(ash, grid))
        assertEquals("copper 2, poke-ball 12, red-apricorn 8", inventory(dataSource))
    }

    @Test
    fun `a table that makes no sense or lacks materials is refused`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        give(dataSource, "red-apricorn", 4)
        give(dataSource, "copper", 1)
        val red = slot("red-apricorn", 1)

        assertEquals("""400 {"error":"grid must have 9 slots"}""", craft(ash, grid(red)))
        assertEquals("""400 {"error":"grid must have 9 slots"}""", craft(ash, grid(*arrayOfNulls<String>(10))))
        assertEquals("""400 {"error":"grid is empty"}""", craft(ash, grid(*arrayOfNulls<String>(9))))
        assertEquals("""400 {"error":"only materials go on the table"}""", craft(ash, pokeBallGrid(center = slot("poke-ball", 1))))
        val quantityError = """400 {"error":"quantity must be between 1 and 999"}"""
        assertEquals(quantityError, craft(ash, pokeBallGrid(center = slot("copper", 0))))
        assertEquals(quantityError, craft(ash, pokeBallGrid(center = slot("copper", 1000))))
        val missing = """400 {"error":"there are not that many materials"}"""
        assertEquals(missing, craft(ash, pokeBallGrid(center = slot("copper", 2))))
        // Four slots of 2 are more than the 4 there are, although one craft would need only 4
        assertEquals(missing, craft(ash, pokeBallGrid(apricorns = 2)))
        assertEquals("copper 1, red-apricorn 4", inventory(dataSource))
    }

    @Test
    fun `a locked recipe looks the same as no recipe`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        give(dataSource, "red-apricorn", 9)
        give(dataSource, "blue-apricorn", 9)
        give(dataSource, "iron", 9)
        val greatBall = grid(null, slot("blue-apricorn"), null, slot("red-apricorn"), slot("iron"), slot("red-apricorn"), null, slot("blue-apricorn"), null)

        assertEquals(noRecipe, craft(ash, greatBall))
        assertEquals(noRecipe, craft(ash, grid(slot("iron"), null, null, null, null, null, null, null, null)))

        give(dataSource, "recipe-great-ball", 1)
        unlock(ash, "great-ball")

        assertEquals("""200 {"ballId":"great-ball","crafts":1,"units":4,"total":4}""", craft(ash, greatBall))
    }

    @Test
    fun `recipes are not mirrored`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        give(dataSource, "black-apricorn", 9)
        give(dataSource, "white-apricorn", 9)
        give(dataSource, "red-apricorn", 9)
        give(dataSource, "gold", 9)
        give(dataSource, "recipe-luxury-ball", 1)
        unlock(ash, "luxury-ball")
        fun luxury(left: String, right: String) =
            grid(null, slot("black-apricorn"), null, slot(left), slot("gold"), slot(right), null, slot("black-apricorn"), null)

        assertEquals(noRecipe, craft(ash, luxury("red-apricorn", "white-apricorn")))
        assertEquals(
            """200 {"ballId":"luxury-ball","crafts":1,"units":4,"total":4}""",
            craft(ash, luxury("white-apricorn", "red-apricorn")),
        )
    }

    @Test
    fun `nothing is crafted past the limit of the balls`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        give(dataSource, "red-apricorn", 8)
        give(dataSource, "copper", 2)
        give(dataSource, "poke-ball", 995)

        assertEquals("""409 {"max":999,"total":995}""", craft(ash, pokeBallGrid(apricorns = 2, center = slot("copper", 2))))
        assertEquals("copper 2, poke-ball 995, red-apricorn 8", inventory(dataSource))
        // Exactly up to the limit is fine
        assertEquals("""200 {"ballId":"poke-ball","crafts":1,"units":4,"total":999}""", craft(ash, pokeBallGrid()))
    }

    @Test
    fun `the Exp Share is crafted once, from the start, and is enabled`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        give(dataSource, "diamond", 12)
        give(dataSource, "iron", 20)
        val slot = { item: String -> """{"itemId":"$item","quantity":2}""" }
        val table = (List(3) { slot("diamond") } + List(3) { slot("iron") } + slot("iron") + "null" + slot("iron"))
            .joinToString(",", """{"grid":[""", "]}")
        suspend fun globals() = client.get("/api/global-items") { bearerAuth(ash) }.describe()

        assertEquals(
            """200 {"ballId":"exp-share","crafts":1,"units":1,"total":1}""",
            postJson("/api/workshop/craft", table, ash).describe(),
        )
        assertEquals("diamond 9, iron 15", inventory(dataSource))
        assertTrue("""{"id":"exp-share","owned":true,"enabled":true}""" in globals())

        assertEquals("""409 {"max":1,"total":1}""", postJson("/api/workshop/craft", table, ash).describe())
        assertEquals("diamond 9, iron 15", inventory(dataSource))
    }

    @Test
    fun `two crafts at once cannot spend the same materials`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        give(dataSource, "red-apricorn", 4)
        give(dataSource, "copper", 1)

        val answers = coroutineScope { List(2) { async { craft(ash, pokeBallGrid()) } }.awaitAll() }

        assertEquals(
            listOf(
                """200 {"ballId":"poke-ball","crafts":1,"units":4,"total":4}""",
                """400 {"error":"there are not that many materials"}""",
            ),
            answers.sorted(),
        )
        assertEquals("copper 0, poke-ball 4, red-apricorn 0", inventory(dataSource))
    }

    @Test
    fun `a recipe item is not a ball of the inventory`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        // The starter pack comes first, and is thrown away
        client.get("/api/inventory") { bearerAuth(ash) }
        postJson("/api/inventory/discard", """{"itemId":"poke-ball","quantity":10}""", ash)
        give(dataSource, "recipe-great-ball", 1)

        assertEquals(
            """200 {"pokeballs":[],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}""",
            client.get("/api/inventory") { bearerAuth(ash) }.describe(),
        )
        assertEquals(
            """400 {"error":"ball is not valid"}""",
            postJson("/api/inventory/throws", """{"ball":"recipe-great-ball"}""", ash).describe(),
        )
        // It does not stop the rescue of a trainer without balls
        val rescue = client.post("/api/inventory/rescue") { bearerAuth(ash) }.describe()
        assertEquals(true, rescue.startsWith("""200 {"granted":true,"""), rescue)
    }

    private suspend fun ApplicationTestBuilder.workshop(token: String) =
        client.get("/api/workshop") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.craft(token: String?, grid: String) =
        postJson("/api/workshop/craft", """{"grid":$grid}""", token).describe()

    private suspend fun ApplicationTestBuilder.unlock(token: String?, ball: String) =
        client.post("/api/workshop/recipes/$ball/unlock") { token?.let { bearerAuth(it) } }.describe()

    private fun slot(item: String, quantity: Int = 1) = """{"itemId":"$item","quantity":$quantity}"""

    private fun grid(vararg slots: String?) = slots.joinToString(",", "[", "]") { it ?: "null" }

    private fun pokeBallGrid(apricorns: Int = 1, center: String = slot("copper")): String {
        val red = slot("red-apricorn", apricorns)
        return grid(null, red, null, red, center, red, null, red, null)
    }

    /** Sets the quantity of an item of the first user. */
    private fun give(dataSource: DataSource, item: String, quantity: Int) {
        dataSource.connection.use { connection ->
            connection.createStatement().use {
                it.executeUpdate("INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (1, '$item', $quantity)")
            }
        }
    }

    private fun inventory(dataSource: DataSource): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(
            "SELECT item_id || ' ' || quantity FROM inventory_items WHERE user_id = 1 ORDER BY item_id COLLATE \"C\"",
        ).use { generateSequence { if (it.next()) it.getString(1) else null }.toList() }
    }.joinToString()
}
