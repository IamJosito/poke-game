package dev.pokegame.idle

import dev.pokegame.support.TestClock
import dev.pokegame.support.buyUpgrade
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import javax.sql.DataSource
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json

/** The upgrades of the shiny token shop for the mine. */
class MineUpgradesTest {
    private val clock = TestClock()

    @Test
    fun `the lantern holds 150 of energy without giving any`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        start(ash)
        leave(ash)
        clock.advance(Duration.ofMinutes(4))

        buyUpgrade(ash, db, "miner-lantern")

        mine(ash).let {
            assertEquals(95, it.energy)
            assertEquals(150, it.maxEnergy)
            assertEquals(360, it.secondsToNext)
        }
        clock.advance(Duration.ofMinutes(36))
        assertEquals(150, mine(ash).energy)
    }

    @Test
    fun `a full mine starts refilling towards 150 from when the lantern is bought`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        mine(ash)
        clock.advance(Duration.ofHours(3))

        buyUpgrade(ash, db, "miner-lantern")

        assertEquals(100, mine(ash).energy)
        clock.advance(Duration.ofMinutes(10))
        assertEquals(125, mine(ash).energy)
        clock.advance(Duration.ofHours(1))
        assertEquals(150, mine(ash).energy)
    }

    @Test
    fun `the energy drink refills every five minutes and keeps the part already waited`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        start(ash)
        leave(ash)
        clock.advance(Duration.ofMinutes(7))
        assertEquals(600, mine(ash).refillSeconds)

        buyUpgrade(ash, db, "energy-drink")

        mine(ash).let {
            assertEquals(95, it.energy)
            assertEquals(300, it.refillSeconds)
            // Seven of ten minutes waited: three of ten left, of five
            assertEquals(90, it.secondsToNext)
        }
        clock.advance(Duration.ofSeconds(90))
        assertEquals(100, mine(ash).energy)
    }

    @Test
    fun `an expedition starts with the lantern holding more than 100`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        chargeAboveHundred(ash, db)

        val response = postJson("/api/idle/mine/expedition", """{"layout":"wide"}""", ash)

        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        assertEquals(120, mine(ash).energy)
    }

    @Test
    fun `a pickaxe is equipped with the lantern holding more than 100`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        chargeAboveHundred(ash, db)

        val response = client.put("/api/idle/mine/pickaxe") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"pickaxe":"wood"}""")
        }

        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        assertEquals(125, mine(ash).energy)
    }

    @Test
    fun `the energy drink is bought with the lantern holding more than 100 and keeps it`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        chargeAboveHundred(ash, db)

        buyUpgrade(ash, db, "energy-drink")

        mine(ash).let {
            assertEquals(125, it.energy)
            assertEquals(300, it.refillSeconds)
        }
    }

    @Test
    fun `the helmet gives five more hits of margin`() {
        val hits = listOf(Mine.SPARE_CLICKS, 10).map {
            Mine.board(Mine.PICKAXES[0], BoardLayout.WIDE, Random(7), it).maxClicks
        }

        assertEquals(5, hits[1] - hits[0])
    }

    @Test
    fun `the helmet counts for the next expedition`() = withApi(clock, random = Random(7)) { db ->
        val ash = registerAndGetToken("ash")
        buyUpgrade(ash, db, "miner-helmet")

        val board = assertNotNull(start(ash).expedition)

        assertEquals(Mine.board(Mine.PICKAXES[0], BoardLayout.WIDE, Random(7), 10).maxClicks, board.maxClicks)
    }

    @Test
    fun `the detector points at one cell with a mineral until it is open`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        buyUpgrade(ash, db, "ore-detector")

        var board = assertNotNull(start(ash).expedition)
        val cell = assertNotNull(board.detected)
        assertTrue(cell in board.minerals.flatMap(board::cellsOf))
        assertTrue(board.hardness[cell] > 0)

        while (board.hardness[cell] > 0) {
            val next = hit(ash, cell).mine.expedition ?: return@withApi
            board = next
            assertEquals(cell.takeIf { next.hardness[cell] > 0 }, next.detected)
        }
    }

    @Test
    fun `without the detector no cell is told, until it is bought half way`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        start(ash)
        val before = client.get("/api/idle/mine") { bearerAuth(ash) }.bodyAsText()
        assertTrue("detected" !in before, before)
        assertNull(mine(ash).expedition?.detected)

        buyUpgrade(ash, db, "ore-detector")

        val board = assertNotNull(mine(ash).expedition)
        val cell = assertNotNull(board.detected)
        assertContains(board.minerals.flatMap(board::cellsOf), cell)
    }

    /** A full mine that buys the lantern and waits for one refill: 125 of energy. */
    private suspend fun ApplicationTestBuilder.chargeAboveHundred(token: String, db: DataSource) {
        mine(token)
        clock.advance(Duration.ofHours(3))
        buyUpgrade(token, db, "miner-lantern")
        clock.advance(Duration.ofMinutes(10))
    }

    private suspend fun ApplicationTestBuilder.mine(token: String) =
        Json.decodeFromString<MineResponse>(client.get("/api/idle/mine") { bearerAuth(token) }.bodyAsText())

    private suspend fun ApplicationTestBuilder.start(token: String) = Json.decodeFromString<MineResponse>(
        postJson("/api/idle/mine/expedition", """{"layout":"wide"}""", token).bodyAsText(),
    )

    private suspend fun ApplicationTestBuilder.hit(token: String, cell: Int) = Json.decodeFromString<ExpeditionResponse>(
        postJson("/api/idle/mine/expedition/hits", """{"cell":$cell}""", token).bodyAsText(),
    )

    private suspend fun ApplicationTestBuilder.leave(token: String) =
        client.delete("/api/idle/mine/expedition") { bearerAuth(token) }
}
