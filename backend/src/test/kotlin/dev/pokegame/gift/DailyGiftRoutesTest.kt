package dev.pokegame.gift

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import dev.pokegame.items.REPEATED_RARE_PAY
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonObject
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals

class DailyGiftRoutesTest {
    private val claimed = """409 {"error":"You have already opened today's gift","code":"GIFT_CLAIMED"}"""

    /** 23:00 in Spain, on a winter day */
    private fun lateClock() = TestClock(Instant.parse("2027-01-15T22:00:00Z"))

    @Test
    fun `a gift a day, which comes back at midnight in Spain`() {
        val clock = lateClock()
        withApi(clock, random = Rolls()) { database ->
            val ash = registerAndGetToken("ash")
            assertEquals("""200 {"available":true,"day":"2027-01-15","secondsToNext":3600}""", status(ash))
            val first = GIFT_POOL.getValue(ItemRarity.COMMON).first()

            val opened = claim(ash)

            assertEquals(HttpStatusCode.OK, opened.status)
            val gift = opened.jsonObject()
            assertEquals(first.id, gift.string("itemId"))
            assertEquals("common", gift.string("rarity"))
            assertEquals("null", gift["money"].toString())
            assertEquals(1, database.owned(first.id))
            assertEquals("""200 {"available":false,"day":"2027-01-15","secondsToNext":3600}""", status(ash))
            assertEquals(claimed, claim(ash).describe())

            clock.advance(Duration.ofHours(1))

            assertEquals("""200 {"available":true,"day":"2027-01-16","secondsToNext":86400}""", status(ash))
            assertEquals(HttpStatusCode.OK, claim(ash).status)
            assertEquals(claimed, claim(ash).describe())
        }
    }

    @Test
    fun `a day missed is lost`() {
        val clock = lateClock()
        withApi(clock) {
            val ash = registerAndGetToken("ash")
            claim(ash)

            clock.advance(Duration.ofDays(3))

            assertEquals(HttpStatusCode.OK, claim(ash).status)
            assertEquals(claimed, claim(ash).describe())
        }
    }

    @Test
    fun `a repeated item is paid with half its price`() {
        val clock = lateClock()
        // Twice the first of the uncommon ones, which is not a berry
        val item = GIFT_POOL.getValue(ItemRarity.UNCOMMON).first { !HeldItemCatalog.isBerry(it.id) }
        val index = GIFT_POOL.getValue(ItemRarity.UNCOMMON).indexOf(item)
        withApi(clock, random = Rolls(70, index, 70, index)) { database ->
            val ash = registerAndGetToken("ash")
            val before = claim(ash).jsonObject()["wallet"] as JsonObject
            clock.advance(Duration.ofDays(1))

            val gift = claim(ash).jsonObject()

            val pay = checkNotNull(item.price) / 2
            assertEquals(pay, gift.long("money"))
            assertEquals(before.long("pokedollars") + pay, (gift["wallet"] as JsonObject).long("pokedollars"))
            assertEquals(1, database.owned(item.id))
        }
    }

    @Test
    fun `a repeated rare item is paid a fixed amount`() {
        val clock = lateClock()
        withApi(clock, random = Rolls(97, 0, 97, 0)) {
            val ash = registerAndGetToken("ash")
            claim(ash)
            clock.advance(Duration.ofDays(1))

            val gift = claim(ash).jsonObject()

            assertEquals("rare", gift.string("rarity"))
            assertEquals(REPEATED_RARE_PAY, gift.long("money"))
        }
    }

    @Test
    fun `claims at once give a single gift, the first time and on later days`() {
        val clock = lateClock()
        withApi(clock) { database ->
            val ash = registerAndGetToken("ash")
            repeat(2) { day ->
                val answers = coroutineScope { List(8) { async { claim(ash).status } }.awaitAll() }

                assertEquals(1, answers.count { it == HttpStatusCode.OK })
                assertEquals(7, answers.count { it == HttpStatusCode.Conflict })
                // Each claim gave an item or paid for it, never more
                assertEquals(1, database.sum("SELECT count(*) FROM daily_gifts"), "day $day")
                clock.advance(Duration.ofDays(1))
            }
        }
    }

    @Test
    fun `each account has its own gift`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        claim(ash)

        assertEquals(HttpStatusCode.OK, claim(misty).status)
    }

    @Test
    fun `without a session there is no gift`() = withApi { database ->
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/daily-gift").status)
        assertEquals(HttpStatusCode.Unauthorized, client.post("/api/daily-gift/claim").status)
        assertEquals(0, database.sum("SELECT count(*) FROM daily_gifts"))
    }

    private suspend fun ApplicationTestBuilder.status(token: String) =
        client.get("/api/daily-gift") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.claim(token: String) = postJson("/api/daily-gift/claim", "{}", token)

    /** How many of that item there are, whether it is a berry or not */
    private fun DataSource.owned(itemId: String): Int =
        if (HeldItemCatalog.isBerry(itemId)) {
            sum("SELECT coalesce(sum(quantity), 0) FROM inventory_items WHERE item_id = '$itemId'")
        } else {
            sum("SELECT count(*) FROM held_items WHERE item_id = '$itemId'")
        }

    private fun DataSource.sum(sql: String): Int = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use {
                it.next()
                it.getInt(1)
            }
        }
    }
}
