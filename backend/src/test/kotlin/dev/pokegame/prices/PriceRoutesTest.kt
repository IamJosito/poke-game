package dev.pokegame.prices

import dev.pokegame.idle.Mine
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.shop.BallCatalog
import dev.pokegame.shop.CosmeticCatalog
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.valueOf
import dev.pokegame.support.withApi
import dev.pokegame.wallet.BerryConfig
import dev.pokegame.workshop.WorkshopCatalog
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.prepareGet
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.utils.io.readUTF8Line
import kotlinx.coroutines.withTimeout
import org.jetbrains.exposed.v1.jdbc.Database
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.time.Duration.Companion.seconds

private const val NO_CHANGES = """200 {"prices":[]}"""
private const val CHANGED = """"code":"PRICE_CHANGED""""

class PriceRoutesTest {
    private val clock = TestClock()

    @Test
    fun `anyone sees the changed prices, none at first`() = withApi(clock) {
        assertEquals(NO_CHANGES, public())
    }

    @Test
    fun `only a confirmed admin sees and changes every price`() = withApi(clock) { dataSource ->
        val brock = registerAndGetToken("brock")
        val ash = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        val expected = listOf(
            null to """401 {"error":"login required"}""",
            brock to """403 {"error":"admin role required"}""",
            ash to """428 {"error":"confirm your password first"}""",
        )

        for ((token, answer) in expected) {
            assertEquals(answer, list(token))
            assertEquals(answer, change(token, "ball/poke-ball", "buy", 300))
        }
        assertEquals(NO_CHANGES, public())
    }

    @Test
    fun `the list has every item with its prices, nulls included`() = withApi(clock) { dataSource ->
        val token = adminToken(dataSource)
        val answer = list(token)

        val expected = BallCatalog.BALLS.size + BerryConfig.BERRIES.size + WorkshopCatalog.MATERIALS.size +
            WorkshopCatalog.RECIPE_ITEMS.size + CosmeticCatalog.CARD_STYLE_PRICES.size +
            CosmeticCatalog.TRAINER_SPRITE_PRICES.size + CosmeticCatalog.THEME_PRICES.size + Mine.PICKAXES.size - 1 +
            CosmeticCatalog.SOUND_STYLE_PRICES.size + TrainingPrices.DEFAULTS.size + HeldItemCatalog.ITEMS.size - BerryConfig.BERRIES.size
        assertEquals(expected, Regex(""""kind":""").findAll(answer).count())
        assertContains(answer, """200 {"items":[{"kind":"ball","id":"poke-ball","buy":200,"sell":null}""")
        assertContains(answer, """{"kind":"ball","id":"master-ball","buy":null,"sell":null}""")
        assertContains(answer, """{"kind":"material","id":"iron","buy":null,"sell":null}""")
        assertContains(answer, """{"kind":"recipe","id":"recipe-great-ball","buy":null,"sell":null}""")
        assertContains(answer, """{"kind":"pickaxe","id":"iron","buy":6000,"sell":null}""")
        assertEquals(false, """"id":"wood"""" in answer)
        assertEquals(false, """"id":"kanto"""" in answer)
        assertContains(answer, """{"kind":"soundStyle","id":"calma","buy":5000,"sell":null}""")
        assertContains(answer, """{"kind":"soundStyle","id":"neon","buy":5000,"sell":null}""")
        assertEquals(false, """"id":"aventura"""" in answer)
        // The berries that only work in battle, and the items to hold, the rare ones without a price
        assertContains(answer, """{"kind":"berry","id":"sitrus-berry","buy":1500,"sell":null}""")
        assertContains(answer, """{"kind":"held-item","id":"charcoal","buy":4000,"sell":null}""")
        assertContains(answer, """{"kind":"held-item","id":"leftovers","buy":null,"sell":null}""")
        assertEquals(1, Regex(""""id":"cheri-berry"""").findAll(answer).count())
        assertEquals(
            """200 {"kind":"soundStyle","id":"neon","buy":6000,"sell":null}""",
            change(token, "soundStyle/neon", "buy", 6000),
        )
    }

    @Test
    fun `a price that cannot be is refused`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val invalid = """"code":"INVALID_PRICE"}"""
        val notSold = """400 {"error":"that item is not sold","code":"NOT_SOLD"}"""
        val notFound = """404 {"error":"item not found","code":"ITEM_NOT_FOUND"}"""

        for ((type, price) in listOf("buy" to 0L, "buy" to 1_000_000L, "sell" to -1L, "sell" to 1_000_000L, "rent" to 5L)) {
            assertContains(change(ash, "ball/poke-ball", type, price), invalid)
        }
        assertEquals(notSold, change(ash, "ball/master-ball", "buy", 5))
        assertEquals(notSold, change(ash, "material/iron", "buy", 5))
        assertEquals(notSold, change(ash, "held-item/leftovers", "buy", 5))
        for (path in listOf("ball/unknown", "coin/poke-ball", "pickaxe/wood", "theme/kanto", "soundStyle/aventura", "held-item/oran-berry")) {
            assertEquals(notFound, change(ash, path, "buy", 5))
        }
        assertEquals("0", query(dataSource, "SELECT count(*) FROM item_prices"))
        assertEquals("0", query(dataSource, "SELECT count(*) FROM admin_audit_log"))
    }

    @Test
    fun `a changed buy price is public and in the history, and back to the first one it is not public`() =
        withApi(clock) { dataSource ->
            val ash = adminToken(dataSource)

            assertEquals(
                """200 {"kind":"ball","id":"poke-ball","buy":300,"sell":null}""",
                change(ash, "ball/poke-ball", "buy", 300),
            )
            assertEquals("""200 {"prices":[{"kind":"ball","id":"poke-ball","price":300}]}""", public())
            // The same price again is no change
            change(ash, "ball/poke-ball", "buy", 300)
            change(ash, "ball/poke-ball", "buy", 200)

            assertEquals(NO_CHANGES, public())
            val history = client.get("/api/admin/history") { bearerAuth(ash) }.describe()
            assertEquals(
                """200 {"entries":[{"id":2,"createdAt":"<date>","adminName":"ash","targetName":null,""" +
                    """"action":"PRICE_CHANGED","kind":"ball","itemId":"poke-ball","priceType":"buy","from":300,"to":200},""" +
                    """{"id":1,"createdAt":"<date>","adminName":"ash","targetName":null,""" +
                    """"action":"PRICE_CHANGED","kind":"ball","itemId":"poke-ball","priceType":"buy","from":200,"to":300}],""" +
                    """"nextBefore":null}""",
                history,
            )
            assertEquals(
                """200 {"entries":[],"nextBefore":null}""",
                client.get("/api/admin/history?target=a") { bearerAuth(ash) }.describe(),
            )
        }

    @Test
    fun `a sell price is only kept, and survives a restart`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)

        assertEquals(
            """200 {"kind":"material","id":"iron","buy":null,"sell":0}""",
            change(ash, "material/iron", "sell", 0),
        )
        change(ash, "pickaxe/iron", "buy", 7_000)

        assertEquals("""200 {"prices":[{"kind":"pickaxe","id":"iron","price":7000}]}""", public())
        assertContains(
            client.get("/api/admin/history") { bearerAuth(ash) }.bodyAsText(),
            """"kind":"material","itemId":"iron","priceType":"sell","from":null,"to":0""",
        )
        val restarted = PriceRepository(Database.connect(dataSource)).current()
        assertEquals(0, restarted.sell(PriceKey(PriceKind.MATERIAL, "iron")))
        assertEquals(7_000, restarted.buy(PriceKey(PriceKind.PICKAXE, "iron")))
    }

    @Test
    fun `a user pays the new price, and not one they were not shown`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        postJson("/api/admin/users/1/money", """{"currency":"pokedollars","quantity":1000,"operation":"give"}""", ash)
        change(ash, "ball/poke-ball", "buy", 300)
        fun cart(total: String) = """{"items":[{"kind":"ball","id":"poke-ball","quantity":2}]$total}"""

        val refused = postJson("/api/shop/checkout", cart(""","total":400"""), ash).describe()
        assertContains(refused, "409 ")
        assertContains(refused, CHANGED)
        assertEquals("1000", query(dataSource, "SELECT pokedollars FROM wallets"))

        assertContains(postJson("/api/shop/checkout", cart(""","total":600"""), ash).describe(), """"charged":600""")
        // Without a total the current price is charged, which no longer fits
        assertContains(postJson("/api/shop/checkout", cart(""), ash).describe(), "402 ")
        assertEquals("400", query(dataSource, "SELECT pokedollars FROM wallets"))
    }

    @Test
    fun `a visitor pays the new price too`() = withApi(clock) { dataSource ->
        change(adminToken(dataSource), "berry/cheri-berry", "buy", 1)
        val cart = """{"items":[{"kind":"berry","id":"cheri-berry","quantity":1}],"total":800}"""

        val refused = postJson("/api/guest-wallet/checkout", cart).describe()

        assertContains(refused, "409 ")
        assertContains(refused, CHANGED)
    }

    @Test
    fun `a pickaxe shows and charges its new price`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        change(ash, "pickaxe/copper", "buy", 100)
        postJson("/api/admin/users/1/money", """{"currency":"pokedollars","quantity":150,"operation":"give"}""", ash)
        postJson("/api/admin/users/1/items", """{"itemId":"copper","quantity":15,"operation":"give"}""", ash)
        suspend fun buy(query: String) =
            client.post("/api/idle/mine/pickaxes/copper/buy$query") { bearerAuth(ash) }.describe()

        assertContains(client.get("/api/idle/mine") { bearerAuth(ash) }.bodyAsText(), """"id":"copper","price":100""")
        assertEquals("""409 {"error":"The price has changed","code":"PRICE_CHANGED"}""", buy("?expectedPrice=4500"))
        assertEquals("""400 {"error":"expectedPrice is not valid"}""", buy("?expectedPrice=cheap"))
        assertContains(buy("?expectedPrice=100"), """"equipped":"copper"""")
        assertEquals("50", query(dataSource, "SELECT pokedollars FROM wallets"))
    }

    @Test
    fun `every open stream hears of a new buy price`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")

        client.prepareGet("/api/notices/stream") { bearerAuth(brock) }.execute { response ->
            val body = response.bodyAsChannel()
            suspend fun lines(count: Int) = List(count) { body.readUTF8Line() }
            withTimeout(10.seconds) {
                assertEquals(listOf(": ping", ""), lines(2))

                // A sell price says nothing, so the next event is the one of the buy price
                change(ash, "ball/poke-ball", "sell", 5)
                change(ash, "ball/poke-ball", "buy", 300)
                assertEquals(listOf("event: prices", "data: {}", ""), lines(3))

                client.post("/api/auth/logout") { bearerAuth(brock) }
                assertNull(body.readUTF8Line())
            }
        }
    }

    private suspend fun ApplicationTestBuilder.public() = client.get("/api/prices").describe()

    private suspend fun ApplicationTestBuilder.list(token: String?) =
        client.get("/api/admin/prices") { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.change(token: String?, path: String, type: String, price: Long) =
        client.put("/api/admin/prices/$path") {
            token?.let { bearerAuth(it) }
            contentType(ContentType.Application.Json)
            setBody("""{"priceType":"$type","price":$price}""")
        }.describe()

    private suspend fun ApplicationTestBuilder.adminToken(dataSource: DataSource): String {
        val token = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        valueOf("expiresAt", postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token).bodyAsText())
        return token
    }

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use { if (it.next()) it.getString(1) else "" }
    }
}
