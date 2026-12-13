package dev.pokegame.idle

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
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.Json
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class MineRoutesTest {
    private val clock = TestClock()

    @Test
    fun `the mine needs a session`() = withApi(clock) {
        val expected = """401 {"error":"login required"}"""

        assertEquals(expected, client.get("/api/idle/mine").describe())
        assertEquals(expected, postJson("/api/idle/mine/expedition", """{"layout":"wide"}""").describe())
        assertEquals(expected, postJson("/api/idle/mine/expedition/hits", """{"cell":0}""").describe())
        assertEquals(expected, client.delete("/api/idle/mine/expedition").describe())
        assertEquals(expected, client.post("/api/idle/mine/pickaxes/copper/buy").describe())
        assertEquals(expected, client.put("/api/idle/mine/pickaxe").describe())
    }

    @Test
    fun `a new mine is full of energy and only has the wooden pickaxe`() = withApi(clock) {
        val ash = registerAndGetToken("ash")

        val mine = mine(ash)

        assertEquals(100, mine.energy)
        assertEquals(0, mine.secondsToNext)
        assertEquals("wood", mine.equipped)
        assertEquals(listOf("wood"), mine.pickaxes.filter { it.owned }.map { it.id })
        assertEquals(Mine.MATERIALS, mine.odds.map { it.itemId })
        assertEquals(listOf(46, 46, 5, 1, 1, 1, 0, 0), mine.odds.map { it.percent })
        assertTrue(mine.odds.none { it.discovered })
        assertNull(mine.expedition)
    }

    @Test
    fun `starting spends energy, which comes back every ten minutes`() = withApi(clock) {
        val ash = registerAndGetToken("ash")

        val started = start(ash)
        assertEquals(95, started.energy)
        assertEquals(600, started.secondsToNext)
        assertNotNull(started.expedition)
        assertEquals(started.expedition, mine(ash).expedition)
        assertEquals(
            """409 {"error":"There is already an expedition","code":"ALREADY_DIGGING"}""",
            postStart(ash, "wide"),
        )

        clock.advance(Duration.ofMinutes(4))
        assertEquals(360, mine(ash).secondsToNext)
        clock.advance(Duration.ofMinutes(6))
        assertEquals(100, mine(ash).energy)
    }

    @Test
    fun `there is no expedition without energy for it`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        mine(ash)
        exec(dataSource, "UPDATE mines SET energy = 4")

        assertEquals("""409 {"error":"Not enough energy","code":"NO_ENERGY"}""", postStart(ash, "wide"))
        assertEquals("""400 {"error":"layout must be wide or narrow"}""", postStart(ash, "round"))
        assertNull(mine(ash).expedition)
    }

    @Test
    fun `phones get a narrow board`() = withApi(clock) {
        val board = assertNotNull(start(registerAndGetToken("ash"), "narrow").expedition)

        assertEquals(8 to 9, board.columns to board.rows)
    }

    @Test
    fun `hits are kept, and leaving only takes what was unearthed`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val board = assertNotNull(start(ash).expedition)
        val cell = board.hardness.indices.first { index -> board.minerals.none { index in board.cellsOf(it) } }

        val hit = hit(ash, cell)
        assertNull(hit.result)
        assertEquals(board.dig(cell), hit.mine.expedition)
        assertEquals(board.dig(cell), mine(ash).expedition)
        assertEquals(
            """400 {"error":"That cell is not on the board"}""",
            postJson("/api/idle/mine/expedition/hits", """{"cell":96}""", ash).describe(),
        )

        val left = expedition(client.delete("/api/idle/mine/expedition") { bearerAuth(ash) }.bodyAsText())
        assertEquals("left", left.result?.reason)
        assertEquals(emptyList(), left.result?.collected)
        assertNull(left.mine.expedition)
        assertEquals(95, left.mine.energy)
        val gone = """404 {"error":"There is no expedition"}"""
        assertEquals(gone, client.delete("/api/idle/mine/expedition") { bearerAuth(ash) }.describe())
        assertEquals(gone, postJson("/api/idle/mine/expedition/hits", """{"cell":0}""", ash).describe())
    }

    @Test
    fun `unearthing everything ends it and fills the bag up to the maximum`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        var board = assertNotNull(start(ash).expedition)
        val mineral = board.minerals.first()
        exec(dataSource, "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (1, '${mineral.itemId}', 998)")
        // One mineral only, so the hits it takes are within the limit
        exec(dataSource, "UPDATE mine_expeditions SET board = '${Json.encodeToString(board.copy(minerals = listOf(mineral), maxClicks = 100))}'")

        var answer = hit(ash, board.cellsOf(mineral).first())
        while (answer.result == null) {
            board = assertNotNull(answer.mine.expedition)
            answer = hit(ash, board.cellsOf(mineral).first { board.hardness[it] > 0 })
        }

        assertEquals("cleared", answer.result?.reason)
        assertEquals(listOf(HarvestedResponse(mineral.itemId, 1)), answer.result?.collected)
        assertEquals("999", query(dataSource, "SELECT quantity FROM inventory_items WHERE item_id = '${mineral.itemId}'"))
        assertEquals(listOf(mineral.itemId), answer.mine.odds.filter { it.discovered }.map { it.itemId })
        assertNull(answer.mine.expedition)
    }

    @Test
    fun `the last hit brings the mine down`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val board = assertNotNull(start(ash).expedition)
        val mineral = Mineral("copper", 0, 0, 3, 3)
        val open = board.copy(
            hardness = board.hardness.indices.map { if (it in board.cellsOf(mineral)) 0 else 3 },
            minerals = listOf(mineral, Mineral("iron", 8, 4, 3, 3)),
            maxClicks = 1,
        )
        exec(dataSource, "UPDATE mine_expeditions SET board = '${Json.encodeToString(open)}'")

        val answer = hit(ash, 95)

        assertEquals("collapsed", answer.result?.reason)
        assertEquals(listOf("copper"), answer.result?.collected?.map { it.itemId })
        assertTrue(answer.result!!.collected.single().quantity in 3..15)
        assertNull(answer.mine.expedition)
    }

    @Test
    fun `pickaxes are bought in order with money and materials, and can be swapped`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")

        assertEquals(
            """409 {"error":"The pickaxe before it comes first","code":"OUT_OF_ORDER"}""",
            buy(ash, "iron"),
        )
        assertEquals("""402 {"error":"Not enough pokédollars","code":"NOT_ENOUGH_MONEY"}""", buy(ash, "copper"))
        exec(dataSource, "UPDATE wallets SET pokedollars = 5000 WHERE user_id = 1")
        assertEquals("""409 {"error":"Not enough materials","code":"MISSING_MATERIALS"}""", buy(ash, "copper"))
        exec(dataSource, "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (1, 'copper', 16)")

        assertTrue(buy(ash, "copper").startsWith("200 "))
        assertEquals("500", query(dataSource, "SELECT pokedollars FROM wallets WHERE user_id = 1"))
        assertEquals("1", query(dataSource, "SELECT quantity FROM inventory_items WHERE item_id = 'copper'"))
        assertEquals("copper", mine(ash).equipped)
        assertEquals("""409 {"error":"That pickaxe is already yours","code":"ALREADY_OWNED"}""", buy(ash, "copper"))
        assertEquals("""404 {"error":"That pickaxe does not exist"}""", buy(ash, "stone"))

        assertTrue(equip(ash, "wood").startsWith("200 "))
        assertEquals("wood", mine(ash).equipped)
        assertEquals("""409 {"error":"That pickaxe is not yours"}""", equip(ash, "iron"))
        assertEquals("""404 {"error":"That pickaxe does not exist"}""", equip(ash, "stone"))
    }

    private suspend fun ApplicationTestBuilder.mine(token: String) =
        Json.decodeFromString<MineResponse>(client.get("/api/idle/mine") { bearerAuth(token) }.bodyAsText())

    private suspend fun ApplicationTestBuilder.postStart(token: String, layout: String) =
        postJson("/api/idle/mine/expedition", """{"layout":"$layout"}""", token).describe()

    private suspend fun ApplicationTestBuilder.start(token: String, layout: String = "wide") =
        Json.decodeFromString<MineResponse>(
            postJson("/api/idle/mine/expedition", """{"layout":"$layout"}""", token).bodyAsText(),
        )

    private fun expedition(body: String) = Json.decodeFromString<ExpeditionResponse>(body)

    private suspend fun ApplicationTestBuilder.hit(token: String, cell: Int) =
        expedition(postJson("/api/idle/mine/expedition/hits", """{"cell":$cell}""", token).bodyAsText())

    private suspend fun ApplicationTestBuilder.buy(token: String, pickaxe: String) =
        client.post("/api/idle/mine/pickaxes/$pickaxe/buy") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.equip(token: String, pickaxe: String) =
        client.put("/api/idle/mine/pickaxe") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"pickaxe":"$pickaxe"}""")
        }.describe()

    private fun exec(dataSource: DataSource, sql: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()
}
