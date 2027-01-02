package dev.pokegame.idle

import dev.pokegame.support.TestClock
import dev.pokegame.support.buyUpgrade
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.giveItem
import dev.pokegame.support.items
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope

private val COLOURS = listOf("black", "blue", "green", "pink", "red", "white", "yellow")

/** The upgrades of the shiny token shop for the Apricorn farm. Ash is user 1. */
class FarmUpgradesTest {
    private val clock = TestClock()

    private fun each(quantity: Int) = COLOURS.joinToString { "$it-apricorn $quantity" }

    @Test
    fun `the fertilizer makes the trees a quarter faster and keeps what they have grown`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        val before = farm(ash)
        assertEquals(2700, seconds(before))
        assertFalse("fasterPercent" in before || "autoHarvest" in before, before)
        clock.advance(Duration.ofSeconds(1350))

        buyUpgrade(ash, db, "special-fertilizer")

        // Half grown: half of 2160 is left
        val after = farm(ash)
        assertEquals(2160, seconds(after))
        assertContains(after, """"fasterPercent":25""")
        assertContains(after, """"secondsLeft":1080""")
        assertFalse(""""secondsLeft":1350""" in after)
        clock.advance(Duration.ofSeconds(1080))
        assertContains(collectAll(ash), """"secondsLeft":2160""")
    }

    @Test
    fun `more hands make room for eight workers instead of five`() = withApi(clock) { db ->
        val ash = registerAndGetToken("ash")
        giveCopies(ash, List(10) { 25 })
        assertEquals(
            """409 {"error":"The farm has room for 5 workers"}""",
            hire(ash, "[1,2,3,4,5,6]"),
        )

        buyUpgrade(ash, db, "extra-hands")

        val hired = hire(ash, "[1,2,3,4,5,6,7,8]")
        assertContains(hired, """"maxWorkers":8""")
        assertEquals(2700 - 8 * 120, seconds(hired))
        assertEquals("""409 {"error":"The farm has room for 8 workers"}""", hire(ash, "[9]"))
    }

    @Test
    fun `ready trees are collected by themselves, one cycle after another`() = withApi(clock, harvest = { 3 }) { db ->
        val ash = registerAndGetToken("ash")
        farm(ash)
        buyUpgrade(ash, db, "auto-harvest")
        assertEquals("", db.items())

        clock.advance(Duration.ofSeconds(3 * 2700 + 100))
        val state = farm(ash)

        assertContains(state, """"autoHarvest":true""")
        assertEquals(each(9), db.items())
        // The fourth cycle started when the third ended
        assertEquals(7, Regex(""""secondsLeft":2600""").findAll(state).count())
    }

    @Test
    fun `after a long absence the inventory fills up and the trees wait`() = withApi(clock, harvest = { 3 }) { db ->
        val ash = registerAndGetToken("ash")
        buyUpgrade(ash, db, "auto-harvest")

        clock.advance(Duration.ofDays(60))
        val state = farm(ash)

        // Only a harvest that fits whole: 996 and no more
        assertEquals(each(996), db.items())
        assertEquals(7, Regex(""""secondsLeft":0""").findAll(state).count())

        // What is spent makes room: the waiting harvest comes in, and the tree grows again from then
        db.giveItem("red-apricorn", 100)
        clock.advance(Duration.ofSeconds(2700))
        farm(ash)
        assertContains(db.items(), "red-apricorn 106")
    }

    @Test
    fun `the Workshop and the bag see what was collected by itself`() = withApi(clock, harvest = { 2 }) { db ->
        val ash = registerAndGetToken("ash")
        buyUpgrade(ash, db, "auto-harvest")
        clock.advance(Duration.ofSeconds(2 * 2700))

        val workshop = client.get("/api/workshop") { bearerAuth(ash) }.bodyAsText()
        assertContains(workshop, """{"itemId":"red-apricorn","quantity":4}""")

        clock.advance(Duration.ofSeconds(2700))
        postJson("/api/inventory/discard", """{"itemId":"red-apricorn","quantity":6}""", ash)
        assertFalse("red-apricorn" in db.items())
    }

    @Test
    fun `buying it collects what waited once, without counting the time before`() =
        withApi(clock, harvest = { 2 }) { db ->
            val ash = registerAndGetToken("ash")
            farm(ash)
            clock.advance(Duration.ofDays(3))

            buyUpgrade(ash, db, "auto-harvest")

            assertEquals(each(2), db.items())
            assertEquals(7, Regex(""""secondsLeft":2700""").findAll(farm(ash)).count())
        }

    @Test
    fun `changing workers counts from that moment`() = withApi(clock, harvest = { 2 }) { db ->
        val ash = registerAndGetToken("ash")
        giveCopies(ash, listOf(25))
        buyUpgrade(ash, db, "auto-harvest")

        // A cycle and a half without the worker, which shortens from 2700 to 2580
        clock.advance(Duration.ofSeconds(2700 + 1350))
        val hired = hire(ash, "[1]")

        assertEquals(each(2), db.items())
        assertEquals(7, Regex(""""secondsLeft":1290""").findAll(hired).count())
        clock.advance(Duration.ofSeconds(1290 + 2580))
        farm(ash)
        assertEquals(each(6), db.items())
    }

    @Test
    fun `several requests at once collect each cycle only once`() = withApi(clock, harvest = { 2 }) { db ->
        val ash = registerAndGetToken("ash")
        buyUpgrade(ash, db, "auto-harvest")
        clock.advance(Duration.ofSeconds(2700))

        val answers = coroutineScope {
            List(6) {
                async { if (it % 2 == 0) farm(ash) else client.get("/api/workshop") { bearerAuth(ash) }.describe() }
            }.awaitAll()
        }

        assertTrue(answers.all { it.startsWith("200 ") }, answers.toString())
        assertEquals(each(2), db.items())
    }

    @Test
    fun `without it ready trees wait to be collected`() = withApi(clock) { db: DataSource ->
        val ash = registerAndGetToken("ash")
        farm(ash)

        clock.advance(Duration.ofDays(2))
        farm(ash)
        client.get("/api/workshop") { bearerAuth(ash) }

        assertEquals("", db.items())
    }

    private suspend fun ApplicationTestBuilder.farm(token: String) =
        client.get("/api/idle/farm") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.hire(token: String, ids: String) =
        postJson("/api/idle/farm/workers", """{"copyIds":$ids}""", token).describe()

    private suspend fun ApplicationTestBuilder.collectAll(token: String) =
        postJson("/api/idle/farm/collect", "", token).describe()

    private fun seconds(answer: String) =
        checkNotNull(Regex(""""secondsPerTree":(\d+)""").find(answer)) { answer }.groupValues[1].toInt()
}
