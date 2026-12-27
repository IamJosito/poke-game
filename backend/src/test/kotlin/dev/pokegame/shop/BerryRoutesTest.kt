package dev.pokegame.shop

import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.WalletRepository
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.statement.HttpResponse
import io.ktor.server.testing.ApplicationTestBuilder
import org.jetbrains.exposed.v1.jdbc.Database
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.assertEquals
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
            "a berry not sold" to checkout(ash, """[{"kind":"berry","id":"unknown-berry","quantity":1}]"""),
            "no units of a berry" to checkout(ash, """[{"kind":"berry","id":"cheri-berry","quantity":0}]"""),
            "wallet" to client.get("/api/wallet") { bearerAuth(ash) },
            "inventory, with the berries in their section" to inventory(ash),
        )

        assertEquals("""
            a zreza and an atania, with the exact money for them and ten chilan -> 200 {"charged":8300,"gifts":[],"wallet":{"pokedollars":0,"shinyTokens":0},"inventory":{"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[{"id":"cheri-berry","quantity":1},{"id":"chesto-berry","quantity":1},{"id":"chilan-berry","quantity":10}],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            one more chilan, without money -> 402 {"error":"The cart costs 600 pokédollars, more than there is"}
            a berry sold as a ball -> 400 {"error":"cheri-berry is not sold"}
            a berry not sold -> 400 {"error":"unknown-berry is not sold"}
            no units of a berry -> 400 {"error":"quantity must be between 1 and 999"}
            wallet -> 200 {"pokedollars":0,"shinyTokens":0}
            inventory, with the berries in their section -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[{"id":"cheri-berry","quantity":1},{"id":"chesto-berry","quantity":1},{"id":"chilan-berry","quantity":10}],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}
        """.trimIndent(), describe(exchanges))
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

            assertEquals("""
                use a berry not owned -> 409 {"error":"There is none of that berry left"}
                use a ball as a berry -> 400 {"error":"berry is not a berry of the shop"}
                use a berry not of the shop -> 400 {"error":"berry is not a berry of the shop"}
                use zreza -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[{"id":"chesto-berry","quantity":1}],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":{"id":"cheri-berry","endsAt":"2026-12-07T10:03:00Z","secondsLeft":180}}
                use zreza again, with none left -> 409 {"error":"There is none of that berry left"}
                a minute later, use atania, which replaces zreza -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":{"id":"chesto-berry","endsAt":"2026-12-07T10:04:00Z","secondsLeft":180}}
                inventory -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":{"id":"chesto-berry","endsAt":"2026-12-07T10:04:00Z","secondsLeft":180}}
            """.trimIndent(), describe(exchanges))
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

            assertEquals("""
                use zreza -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":{"id":"cheri-berry","endsAt":"2026-12-07T10:03:00Z","secondsLeft":180}}
                one second before the three minutes -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":{"id":"cheri-berry","endsAt":"2026-12-07T10:03:00Z","secondsLeft":1}}
                at three minutes, with no berry working -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}
            """.trimIndent(), describe(exchanges))
        }
    }

    @Test
    fun `using a berry needs a valid session`() = withApi {
        assertEquals(
            """
                use a berry -> 401 {"error":"login required"}
            """.trimIndent(),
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

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n")
}
