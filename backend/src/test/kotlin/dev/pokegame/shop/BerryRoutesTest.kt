package dev.pokegame.shop

import dev.pokegame.support.TestClock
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
import io.ktor.client.request.put
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.server.testing.ApplicationTestBuilder
import org.jetbrains.exposed.v1.jdbc.Database
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test

class BerryRoutesTest {
    @Test
    fun `berries are bought with the exact money, or nothing changes`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        inventory(ash)
        // Zreza and Atania, and ten Chilan, which bring no gift ball
        pay(dataSource, 800 + 1_500 + 6_000)
        val exchanges = listOf(
            "a zreza and an atania, with the exact money for them and ten chilan" to checkout(
                ash,
                """[{"kind":"berry","id":"cheri-berry","quantity":1},{"kind":"berry","id":"chesto-berry","quantity":1},""" +
                    """{"kind":"berry","id":"chilan-berry","quantity":10}]""",
            ),
            "one more chilan, without money" to checkout(ash, """[{"kind":"berry","id":"chilan-berry","quantity":1}]"""),
            "a berry sold as a ball" to checkout(ash, """[{"kind":"ball","id":"cheri-berry","quantity":1}]"""),
            "a berry not sold" to checkout(ash, """[{"kind":"berry","id":"oran-berry","quantity":1}]"""),
            "no units of a berry" to checkout(ash, """[{"kind":"berry","id":"cheri-berry","quantity":0}]"""),
            "wallet" to client.get("/api/wallet") { bearerAuth(ash) },
            "inventory, with the berries in their section" to inventory(ash),
        )

        assertMatchesSnapshot("berries-checkout", describe(exchanges))
    }

    @Test
    fun `only a berry the trainer has can be used, and a new one replaces the one working`() {
        val clock = TestClock()
        withApi(clock) { dataSource ->
            val ash = registerAndGetToken("ash")
            inventory(ash)
            pay(dataSource, 800 + 1_500)
            checkout(ash, """[{"kind":"berry","id":"cheri-berry","quantity":1},{"kind":"berry","id":"chesto-berry","quantity":1}]""")
            val exchanges = buildList {
                add("use a berry not owned" to useBerry(ash, "rawst-berry"))
                add("use a ball as a berry" to useBerry(ash, "poke-ball"))
                add("use a berry not of the shop" to useBerry(ash, "oran-berry"))
                add("use zreza" to useBerry(ash, "cheri-berry"))
                add("use zreza again, with none left" to useBerry(ash, "cheri-berry"))
                clock.advance(Duration.ofMinutes(1))
                add("a minute later, use atania, which replaces zreza" to useBerry(ash, "chesto-berry"))
                add("inventory" to inventory(ash))
            }

            assertMatchesSnapshot("berries-use", describe(exchanges))
        }
    }

    @Test
    fun `a berry works for three minutes`() {
        val clock = TestClock()
        withApi(clock) { dataSource ->
            val ash = registerAndGetToken("ash")
            inventory(ash)
            pay(dataSource, 800)
            checkout(ash, """[{"kind":"berry","id":"cheri-berry","quantity":1}]""")
            val exchanges = buildList {
                add("use zreza" to useBerry(ash, "cheri-berry"))
                clock.advance(Duration.ofMinutes(3).minusSeconds(1))
                add("one second before the three minutes" to inventory(ash))
                clock.advance(Duration.ofSeconds(1))
                add("at three minutes, with no berry working" to inventory(ash))
            }

            assertMatchesSnapshot("berries-expire", describe(exchanges))
        }
    }

    @Test
    fun `meloc pays half again for each story capture while it works`() {
        val clock = TestClock()
        withApi(clock) { dataSource ->
            val ash = registerAndGetToken("ash")
            inventory(ash)
            pay(dataSource, 1_000)
            checkout(ash, """[{"kind":"berry","id":"pecha-berry","quantity":1}]""")
            val exchanges = buildList {
                add("pidgey without a berry" to capture(ash, 16))
                add("use meloc" to useBerry(ash, "pecha-berry"))
                // 300 for a common one, 150 more from the berry and the bonus of the first capture apart
                add("rattata, first of its species, with meloc" to capture(ash, 19))
                add("mewtwo, shiny, with meloc" to capture(ash, 150, shiny = true))
                clock.advance(Duration.ofMinutes(3))
                add("pidgey once meloc is over" to capture(ash, 16))
            }

            assertMatchesSnapshot("berries-meloc", describe(exchanges))
        }
    }

    @Test
    fun `a visitor keeps berries in the signed wallet and takes the working one to the account`() {
        val clock = TestClock()
        withApi(clock) {
            var token = tokenOf(postJson("/api/guest-wallet/inventory", "{}"))
            val none = postJson("/api/guest-wallet/berries", """{"berry":"pecha-berry","token":"$token"}""")
            // Mewtwo pays 3,000 and the first capture bonus 500
            token = tokenOf(postJson("/api/guest-wallet/captures", """{"pokemonId":150,"token":"$token"}"""))
            val bought = postJson(
                "/api/guest-wallet/checkout",
                """{"items":[{"kind":"berry","id":"pecha-berry","quantity":2}],"token":"$token"}""",
            )
            token = tokenOf(bought)
            val used = postJson("/api/guest-wallet/berries", """{"berry":"pecha-berry","token":"$token"}""")
            token = tokenOf(used)
            val caught = postJson("/api/guest-wallet/captures", """{"pokemonId":16,"token":"$token"}""")
            token = tokenOf(caught)
            clock.advance(Duration.ofMinutes(1))
            val ash = registerAndGetToken("ash")
            val exchanges = listOf(
                "use a berry not owned" to none,
                "buy two meloc" to bought,
                "use one" to used,
                "pidgey with meloc" to caught,
                "a minute later, import into ash" to postJson("/api/wallet/import", """{"token":"$token"}""", ash),
                "inventory of ash, with the berry still working" to inventory(ash),
            )

            assertMatchesSnapshot("berries-guest", describe(exchanges))
        }
    }

    @Test
    fun `a visitor's berry stops working after three minutes too`() {
        val clock = TestClock()
        withApi(clock) {
            var token = tokenOf(postJson("/api/guest-wallet/inventory", "{}"))
            token = tokenOf(postJson("/api/guest-wallet/captures", """{"pokemonId":150,"token":"$token"}"""))
            token = tokenOf(
                postJson("/api/guest-wallet/checkout", """{"items":[{"kind":"berry","id":"pecha-berry","quantity":1}],"token":"$token"}"""),
            )
            token = tokenOf(postJson("/api/guest-wallet/berries", """{"berry":"pecha-berry","token":"$token"}"""))
            clock.advance(Duration.ofMinutes(3))
            val exchanges = listOf(
                "inventory at three minutes" to postJson("/api/guest-wallet/inventory", """{"token":"$token"}"""),
                "pidgey without meloc" to postJson("/api/guest-wallet/captures", """{"pokemonId":16,"token":"$token"}"""),
                "a berry with a made up token" to postJson("/api/guest-wallet/berries", """{"berry":"pecha-berry","token":"x.y"}"""),
            )

            assertMatchesSnapshot("berries-guest-expire", describe(exchanges))
        }
    }

    @Test
    fun `using a berry needs a valid session`() = withApi {
        assertMatchesSnapshot(
            "berries-without-session",
            describe(listOf("use a berry" to postJson("/api/inventory/berries", """{"berry":"cheri-berry"}"""))),
        )
    }

    /** Ash is the first user of each test database */
    private suspend fun pay(dataSource: DataSource, pokedollars: Long) {
        WalletRepository(Database.connect(dataSource)).credit(1, Earnings(Money(pokedollars)))
    }

    private suspend fun ApplicationTestBuilder.inventory(token: String) =
        client.get("/api/inventory") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.checkout(token: String, items: String) =
        postJson("/api/shop/checkout", """{"items":$items}""", token)

    private suspend fun ApplicationTestBuilder.useBerry(token: String, berry: String) =
        postJson("/api/inventory/berries", """{"berry":"$berry"}""", token)

    private suspend fun ApplicationTestBuilder.capture(token: String, pokemonId: Int, shiny: Boolean = false) =
        client.put("/api/captures/$pokemonId" + if (shiny) "?shiny=true" else "") { bearerAuth(token) }

    private suspend fun tokenOf(response: HttpResponse) =
        checkNotNull(guestTokenPattern.find(response.bodyAsText())).groupValues[1]

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) ->
            "$name -> ${response.describe().replace(guestTokenPattern, "\"token\":\"<wallet>\"")}"
        }.joinToString("\n")
}

private val guestTokenPattern = Regex(""""token":"([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"""")
