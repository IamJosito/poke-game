package dev.pokegame.idle

import dev.pokegame.support.importBody
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

private val COLOURS = listOf("red", "blue", "yellow", "green", "pink", "white", "black")

class FarmRoutesTest {
    private val clock = TestClock()

    @Test
    fun `the farm needs a session`() = withApi(clock) {
        val expected = """401 {"error":"login required"}"""

        assertEquals(expected, farm(null))
        assertEquals(expected, hire(null, "[1]"))
        assertEquals(expected, dismiss(null, "1"))
        assertEquals(expected, collect(null, "0"))
        assertEquals(expected, collectAll(null))
    }

    @Test
    fun `the first read plants a tree of each colour and time makes them ready`() = withApi(clock) {
        val ash = registerAndGetToken("ash")

        assertEquals("200 " + farmJson(left = 2700), farm(ash))

        // Half a second still counts as a whole one
        clock.advance(Duration.ofMillis(500))
        assertEquals("200 " + farmJson(left = 2700), farm(ash))

        clock.advance(Duration.ofMillis(2_699_500))
        assertEquals("200 " + farmJson(left = 0), farm(ash))

        clock.advance(Duration.ofHours(5))
        assertEquals("200 " + farmJson(left = 0), farm(ash))
    }

    @Test
    fun `each worker shortens the trees by what its rarity saves`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        catch(ash, 25, 11, 1, 150, 144)

        assertEquals(2580, seconds(hire(ash, "[1]")))
        assertEquals(2400, seconds(hire(ash, "[2]")))
        assertEquals(2100, seconds(hire(ash, "[3]")))
        assertEquals(1584, seconds(hire(ash, "[4]")))

        val full = hire(ash, "[5]")
        assertEquals(1068, seconds(full))
        assertTrue(
            """"workers":[{"copyId":1,"pokemonId":25,"shiny":false,"rarity":"common"},""" +
                """{"copyId":2,"pokemonId":11,"shiny":false,"rarity":"uncommon"},""" +
                """{"copyId":3,"pokemonId":1,"shiny":false,"rarity":"rare"},""" +
                """{"copyId":4,"pokemonId":150,"shiny":false,"rarity":"legendary"},""" +
                """{"copyId":5,"pokemonId":144,"shiny":false,"rarity":"legendary"}]""" in full,
            full,
        )
    }

    @Test
    fun `five legendaries leave the shortest time`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        catch(ash, 144, 145, 146, 150, 151)

        assertEquals(120, seconds(hire(ash, "[1,2,3,4,5]")))
    }

    @Test
    fun `what is left of the growing trees is rescaled and the ready ones stay ready`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        catch(ash, 150, 25)
        farm(ash)
        clock.advance(Duration.ofSeconds(900))

        // 1800 seconds left of 2700 become 1456 of 2184
        assertTrue(hire(ash, "[1]").startsWith("200 " + farmStart(1456)))
        val dismissed = dismiss(ash, "1")
        assertEquals("200 " + farmJson(left = 1800), dismissed)

        clock.advance(Duration.ofSeconds(1800))
        assertTrue(hire(ash, "[2]").startsWith("200 " + farmStart(0)))
        assertTrue(dismiss(ash, "2").startsWith("200 " + farmStart(0)))
    }

    @Test
    fun `hiring is all or nothing`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        catch(ash, 25, 25, 25, 25, 25, 25)
        catch(misty, 7)
        val invalid = """400 {"error":"copyIds must be from 1 to 3000 positive integers"}"""

        assertEquals(invalid, hire(ash, "[]"))
        assertEquals(invalid, hire(ash, "[0]"))
        assertEquals("""409 {"error":"That copy does not exist"}""", hire(ash, "[1,7]"))
        assertEquals("""409 {"error":"That copy does not exist"}""", hire(ash, "[99]"))
        assertEquals("""409 {"error":"The farm has room for 5 workers"}""", hire(ash, "[1,2,3,4,5,6]"))
        assertEquals("200 " + farmJson(left = 2700), farm(ash))

        assertEquals(2580, seconds(hire(ash, "[1,1]")))
        assertEquals("""409 {"error":"That copy already works on the farm"}""", hire(ash, "[2,1]"))
        assertEquals("""409 {"error":"The farm has room for 5 workers"}""", hire(ash, "[2,3,4,5,6]"))
        assertEquals(2580, seconds(farm(ash)))
    }

    @Test
    fun `only a worker of the own farm can be dismissed`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        catch(ash, 25)
        hire(ash, "[1]")
        val notFound = """404 {"error":"That copy does not work on the farm"}"""

        assertEquals(notFound, dismiss(misty, "1"))
        assertEquals(notFound, dismiss(ash, "2"))
        assertEquals(notFound, dismiss(ash, "abc"))
        assertEquals(2700, seconds(dismiss(ash, "1")))
        assertEquals(notFound, dismiss(ash, "1"))
    }

    @Test
    fun `a ready tree is collected once and replanted`() = withApi(clock, harvest = { 3 }) { dataSource ->
        val ash = registerAndGetToken("ash")
        val noTree = """404 {"error":"That tree does not exist"}"""
        val notReady = """409 {"error":"That tree is not ready yet"}"""

        assertEquals(noTree, collect(ash, "7"))
        assertEquals(noTree, collect(ash, "-1"))
        assertEquals(noTree, collect(ash, "abc"))
        assertEquals(notReady, collect(ash, "0"))

        clock.advance(Duration.ofSeconds(2699))
        assertEquals(notReady, collect(ash, "1"))
        clock.advance(Duration.ofSeconds(1))

        val collected = collect(ash, "1")
        assertEquals(
            """200 {"collected":[{"itemId":"blue-apricorn","quantity":3}],"farm":""" +
                farmJson(left = 0, replanted = setOf(1)) + "}",
            collected,
        )
        assertEquals(notReady, collect(ash, "1"))
        assertEquals("blue-apricorn 3", inventory(dataSource))
    }

    @Test
    fun `what does not fit in the inventory is lost and a full colour waits`() =
        withApi(clock, harvest = { 5 }) { dataSource ->
            val ash = registerAndGetToken("ash")
            farm(ash)
            give(dataSource, "red-apricorn", 998)
            give(dataSource, "blue-apricorn", 999)
            clock.advance(Duration.ofSeconds(2700))

            assertEquals("""409 {"error":"No more of that Apricorn fit"}""", collect(ash, "1"))
            assertTrue(collect(ash, "0").startsWith("""200 {"collected":[{"itemId":"red-apricorn","quantity":1}],"""))

            val rest = collectAll(ash)
            val expected = COLOURS.drop(2).joinToString(",") { """{"itemId":"$it-apricorn","quantity":5}""" }
            // Blue keeps waiting and red was just replanted
            assertEquals(
                """200 {"collected":[$expected],"farm":""" +
                    farmJson(left = 2700, ready = setOf(1)) + "}",
                rest,
            )
            assertEquals(
                "black-apricorn 5, blue-apricorn 999, green-apricorn 5, pink-apricorn 5, red-apricorn 999, " +
                    "white-apricorn 5, yellow-apricorn 5",
                inventory(dataSource),
            )
        }

    @Test
    fun `collecting everything with nothing ready collects nothing`() = withApi(clock) {
        val ash = registerAndGetToken("ash")

        assertEquals("""200 {"collected":[],"farm":${farmJson(left = 2700)}}""", collectAll(ash))
    }

    @Test
    fun `two collects at once give the Apricorns once`() = withApi(clock, harvest = { 2 }) { dataSource ->
        val ash = registerAndGetToken("ash")
        farm(ash)
        clock.advance(Duration.ofSeconds(2700))

        val statuses = coroutineScope {
            List(4) { async { collect(ash, "0").take(3) } }.awaitAll()
        }

        assertEquals(listOf("200", "409", "409", "409"), statuses.sorted())
        assertEquals("red-apricorn 2", inventory(dataSource))
    }

    @Test
    fun `the harvest is from two to five by default`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        farm(ash)
        clock.advance(Duration.ofSeconds(2700))

        val quantities = Regex(""""quantity":(\d+)""").findAll(collectAll(ash)).map { it.groupValues[1].toInt() }.toList()

        assertEquals(7, quantities.size)
        assertTrue(quantities.all { it in 2..5 }, quantities.toString())
    }

    @Test
    fun `deleting a copy or a user takes their farm rows with them`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        catch(ash, 25, 1)
        hire(ash, "[1,2]")

        execute(dataSource, "DELETE FROM pokemon_copies WHERE id = 1")
        assertEquals("1", count(dataSource, "farm_workers"))

        execute(dataSource, "DELETE FROM users")
        assertEquals("0", count(dataSource, "farm_workers"))
        assertEquals("0", count(dataSource, "farm_trees"))
    }

    private fun farmStart(firstLeft: Int) = """{"trees":[{"slot":0,"itemId":"red-apricorn","secondsLeft":$firstLeft}"""

    /** A farm without workers, with [left] seconds for every tree but the ones told apart. */
    private fun farmJson(left: Int, replanted: Set<Int> = emptySet(), ready: Set<Int> = emptySet()): String {
        val trees = COLOURS.mapIndexed { slot, colour ->
            val seconds = when (slot) {
                in replanted -> 2700
                in ready -> 0
                else -> left
            }
            """{"slot":$slot,"itemId":"$colour-apricorn","secondsLeft":$seconds}"""
        }.joinToString(",")
        return """{"trees":[$trees],"workers":[],"secondsPerTree":2700,"maxWorkers":5}"""
    }

    private fun seconds(response: String): Int {
        assertTrue(response.startsWith("200 "), response)
        return Regex(""""secondsPerTree":(\d+)""").find(response)!!.groupValues[1].toInt()
    }

    private suspend fun ApplicationTestBuilder.catch(token: String, vararg pokemonIds: Int) {
        postJson("/api/captures/import", importBody(pokemonIds.toList()), token)
    }

    private suspend fun ApplicationTestBuilder.farm(token: String?) =
        client.get("/api/idle/farm") { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.hire(token: String?, copyIds: String) =
        postJson("/api/idle/farm/workers", """{"copyIds":$copyIds}""", token).describe()

    private suspend fun ApplicationTestBuilder.dismiss(token: String?, copyId: String) =
        client.delete("/api/idle/farm/workers/$copyId") { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.collect(token: String?, slot: String) =
        client.post("/api/idle/farm/trees/$slot/collect") { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.collectAll(token: String?) =
        client.post("/api/idle/farm/collect") { token?.let { bearerAuth(it) } }.describe()

    private fun execute(dataSource: DataSource, sql: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private fun queryRows(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery(sql)
            generateSequence { if (rows.next()) rows.getString(1) else null }.toList().joinToString()
        }
    }

    private fun count(dataSource: DataSource, table: String) = queryRows(dataSource, "SELECT count(*) FROM $table")

    private fun give(dataSource: DataSource, item: String, quantity: Int) = execute(
        dataSource,
        "INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, '$item', $quantity FROM users",
    )

    private fun inventory(dataSource: DataSource) = queryRows(
        dataSource,
        """SELECT item_id || ' ' || quantity FROM inventory_items ORDER BY item_id COLLATE "C"""",
    )
}
