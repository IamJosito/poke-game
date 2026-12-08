package dev.pokegame.shop

import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.WalletRepository
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import org.jetbrains.exposed.v1.jdbc.Database
import java.time.LocalDate
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals

class ShopRoutesTest {
    @Test
    fun `a new trainer gets the starter pack once and spends a ball on each throw`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "inventory the first time" to inventory(ash),
            "inventory again" to inventory(ash),
            "throw a poke ball" to throwBall(ash, "poke-ball"),
            "throw a ball not owned" to throwBall(ash, "ultra-ball"),
            "throw something that is not a ball" to throwBall(ash, "oran-berry"),
        )

        assertMatchesSnapshot("shop-starter-and-throws", describe(exchanges))
    }

    @Test
    fun `a trainer without balls gets a basic one, five times a day`() = withApi {
        val ash = registerAndGetToken("ash")
        inventory(ash)
        val exchanges = buildList {
            add("rescue while there are balls" to rescue(ash))
            repeat(10) { throwBall(ash, "poke-ball") }
            repeat(5) {
                add("rescue ${it + 1}" to rescue(ash))
                throwBall(ash, "poke-ball")
            }
            add("rescue 6, which sends to the arcade" to rescue(ash))
        }

        assertMatchesSnapshot("shop-rescue-limit", describe(exchanges))
    }

    @Test
    fun `the daily rescue balls are counted on the server and start again the next day`() = withApi { dataSource ->
        val inventories = InventoryRepository(Database.connect(dataSource))
        val today = LocalDate.of(2026, 12, 7)
        val guest = java.util.UUID.randomUUID()

        val given = (1..6).map { inventories.takeGuestRescue(guest, today) }
        val tomorrow = inventories.takeGuestRescue(guest, today.plusDays(1))

        assertEquals(listOf(4, 3, 2, 1, 0, null), given)
        assertEquals(4, tomorrow)
    }

    @Test
    fun `a cart is bought with the exact money, or nothing changes`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        inventory(ash)
        pay(dataSource, 2_000 + 600)
        val exchanges = listOf(
            "ten poke balls and a great ball, with a premier ball as a gift" to
                checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":10},{"kind":"ball","id":"great-ball","quantity":1}]"""),
            "one more poke ball, without money" to checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":1}]"""),
            "wallet" to client.get("/api/wallet") { bearerAuth(ash) },
            "inventory" to inventory(ash),
        )

        assertMatchesSnapshot("shop-checkout-money", describe(exchanges))
    }

    @Test
    fun `carts that make no sense are refused`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 100_000)
        val carts = listOf(
            "empty" to "[]",
            "no units" to """[{"kind":"ball","id":"poke-ball","quantity":0}]""",
            "negative units" to """[{"kind":"ball","id":"poke-ball","quantity":-5}]""",
            "too many units" to """[{"kind":"ball","id":"poke-ball","quantity":1000}]""",
            "a ball not sold" to """[{"kind":"ball","id":"master-ball","quantity":1}]""",
            "the gift ball" to """[{"kind":"ball","id":"premier-ball","quantity":1}]""",
            "the same ball twice" to
                """[{"kind":"ball","id":"poke-ball","quantity":1},{"kind":"ball","id":"poke-ball","quantity":1}]""",
            "a free style" to """[{"kind":"card-style","id":"classic","quantity":1}]""",
            "two of a style" to """[{"kind":"card-style","id":"journal","quantity":2}]""",
            "an unknown sprite" to """[{"kind":"trainer-sprite","id":"nobody","quantity":1}]""",
        )
        val exchanges = carts.map { (name, cart) -> name to checkout(ash, cart) } +
            ("wallet after all of them" to client.get("/api/wallet") { bearerAuth(ash) })

        assertMatchesSnapshot("shop-checkout-invalid", describe(exchanges))
    }

    @Test
    fun `a cosmetic is bought once and only then can be worn`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 3_000)
        val exchanges = listOf(
            "wear a style not bought" to wear(ash, """{"cardStyle":"journal"}"""),
            "buy the style and a sprite" to checkout(
                ash,
                """[{"kind":"card-style","id":"journal","quantity":1},{"kind":"trainer-sprite","id":"brock","quantity":1}]""",
            ),
            "buy the style again" to checkout(ash, """[{"kind":"card-style","id":"journal","quantity":1}]"""),
            "wear them" to wear(ash, """{"cardStyle":"journal","trainerSprite":"brock"}"""),
            "wear a free one" to wear(ash, """{"trainerSprite":"red"}"""),
            "wear a sprite not bought" to wear(ash, """{"trainerSprite":"misty"}"""),
        )

        assertMatchesSnapshot("shop-cosmetics", describe(exchanges))
    }

    @Test
    fun `a theme is bought once and only then can be worn`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 12_000)
        val exchanges = listOf(
            "wear a theme not bought" to wear(ash, """{"theme":"league"}"""),
            "wear a theme that does not exist" to wear(ash, """{"theme":"johto"}"""),
            "wear the free kanto" to wear(ash, """{"theme":"kanto"}"""),
            "buy the free kanto" to checkout(ash, """[{"kind":"theme","id":"kanto","quantity":1}]"""),
            "buy a theme that does not exist" to checkout(ash, """[{"kind":"theme","id":"johto","quantity":1}]"""),
            "buy league and a design, without enough money" to checkout(
                ash,
                """[{"kind":"theme","id":"league","quantity":1},{"kind":"card-style","id":"pixel","quantity":1}]""",
            ),
            "buy league and a design" to checkout(
                ash,
                """[{"kind":"theme","id":"league","quantity":1},{"kind":"card-style","id":"journal","quantity":1}]""",
            ),
            "buy league again" to checkout(ash, """[{"kind":"theme","id":"league","quantity":1}]"""),
            "wear league and the design" to wear(ash, """{"theme":"league","cardStyle":"journal"}"""),
            "wear a design not bought" to wear(ash, """{"cardStyle":"pixel"}"""),
            "stored" to client.get("/api/auth/me") { bearerAuth(ash) },
        )

        assertMatchesSnapshot("shop-themes", describe(exchanges))
    }

    @Test
    fun `a theme a visitor bought goes to the account and can be worn there`() = withApi {
        var token = tokenOf(postJson("/api/guest-wallet/inventory", "{}"))
        // Mewtwo pays 3,000 and the first capture bonus 500
        token = tokenOf(postJson("/api/guest-wallet/captures", """{"pokemonId":150,"token":"$token"}"""))
        val bought = postJson(
            "/api/guest-wallet/checkout",
            """{"items":[{"kind":"theme","id":"forest","quantity":1}],"token":"$token"}""",
        )
        token = tokenOf(bought)
        val again = postJson(
            "/api/guest-wallet/checkout",
            """{"items":[{"kind":"theme","id":"forest","quantity":1}],"token":"$token"}""",
        )
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "buy forest" to bought,
            "buy forest again" to again,
            "ash wears forest before the import" to wear(ash, """{"theme":"forest"}"""),
            "import into ash" to postJson("/api/wallet/import", """{"token":"$token"}""", ash),
            "ash wears forest" to wear(ash, """{"theme":"forest"}"""),
        )

        assertMatchesSnapshot("shop-guest-theme", describe(exchanges))
    }

    @Test
    fun `a visitor plays and shops with a signed wallet, which goes to the account once`() = withApi {
        val start = postJson("/api/guest-wallet/inventory", "{}")
        var token = tokenOf(start)
        val again = postJson("/api/guest-wallet/inventory", """{"token":"$token"}""")
        token = tokenOf(again)
        val thrown = postJson("/api/guest-wallet/throws", """{"ball":"poke-ball","token":"$token"}""")
        token = tokenOf(thrown)
        val poor = postJson("/api/guest-wallet/checkout", """{"items":[{"kind":"ball","id":"poke-ball","quantity":1}],"token":"$token"}""")
        // Mewtwo pays 3,000 and the first capture bonus 500
        val caught = postJson("/api/guest-wallet/captures", """{"pokemonId":150,"token":"$token"}""")
        token = tokenOf(caught)
        val bought = postJson(
            "/api/guest-wallet/checkout",
            """{"items":[{"kind":"ball","id":"poke-ball","quantity":10},{"kind":"trainer-sprite","id":"brock","quantity":1}],"token":"$token"}""",
        )
        token = tokenOf(bought)
        val rescueWithBalls = postJson("/api/guest-wallet/rescue", """{"token":"$token"}""")
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "start" to start,
            "start again, without a second pack" to again,
            "throw" to thrown,
            "buy without money" to poor,
            "catch mewtwo" to caught,
            "buy ten balls and a sprite" to bought,
            "rescue while there are balls" to rescueWithBalls,
            "import into ash" to postJson("/api/wallet/import", """{"token":"$token"}""", ash),
            "inventory of ash, with the starter pack already given" to inventory(ash),
            "ash wears the sprite" to wear(ash, """{"trainerSprite":"brock"}"""),
            "throw with a made up token" to postJson("/api/guest-wallet/throws", """{"ball":"poke-ball","token":"x.y"}"""),
        )

        assertMatchesSnapshot("shop-guest", describe(exchanges))
    }

    @Test
    fun `a visitor without balls gets a rescue ball`() = withApi {
        var token = tokenOf(postJson("/api/guest-wallet/inventory", "{}"))
        repeat(10) { token = tokenOf(postJson("/api/guest-wallet/throws", """{"ball":"poke-ball","token":"$token"}""")) }
        val none = postJson("/api/guest-wallet/throws", """{"ball":"poke-ball","token":"$token"}""")
        val rescued = postJson("/api/guest-wallet/rescue", """{"token":"$token"}""")

        assertMatchesSnapshot("shop-guest-rescue", describe(listOf("throw without balls" to none, "rescue" to rescued)))
    }

    @Test
    fun `the inventory and the shop need a valid session`() = withApi {
        val exchanges = listOf(
            "inventory" to client.get("/api/inventory"),
            "throw" to postJson("/api/inventory/throws", """{"ball":"poke-ball"}"""),
            "rescue" to client.post("/api/inventory/rescue"),
            "checkout" to postJson("/api/shop/checkout", """{"items":[]}"""),
        )

        assertMatchesSnapshot("shop-without-session", describe(exchanges))
    }

    /** Ash is the first user of each test database */
    private suspend fun pay(dataSource: DataSource, pokedollars: Long) {
        WalletRepository(Database.connect(dataSource)).credit(1, Earnings(Money(pokedollars)))
    }

    private suspend fun ApplicationTestBuilder.inventory(token: String) =
        client.get("/api/inventory") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.throwBall(token: String, ball: String) =
        postJson("/api/inventory/throws", """{"ball":"$ball"}""", token)

    private suspend fun ApplicationTestBuilder.rescue(token: String) =
        client.post("/api/inventory/rescue") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.checkout(token: String, items: String) =
        postJson("/api/shop/checkout", """{"items":$items}""", token)

    private suspend fun ApplicationTestBuilder.wear(token: String, body: String) =
        client.patch("/api/trainer") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody(body)
        }

    private suspend fun tokenOf(response: HttpResponse) =
        checkNotNull(guestTokenPattern.find(response.bodyAsText())).groupValues[1]

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) ->
            "$name -> ${response.describe().replace(guestTokenPattern, "\"token\":\"<wallet>\"")}"
        }.joinToString("\n")
}

private val guestTokenPattern = Regex(""""token":"([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"""")
