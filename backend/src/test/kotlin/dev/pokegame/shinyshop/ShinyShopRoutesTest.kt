package dev.pokegame.shinyshop

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

/** The shiny token shop. The purchases use upgrades of their own, whatever is on sale. Ash is user 1. */
class ShinyShopRoutesTest {
    private val catalog = ShinyCatalog(
        listOf(
            ShinyUpgrade("cheap", "wild", 5, mapOf("times" to 2.0), available = true),
            ShinyUpgrade("dear", "battle", 50, available = true),
            ShinyUpgrade("soon", "style", 1),
        ),
    )

    private val owned = """409 {"error":"the upgrade is already yours","code":"ALREADY_OWNED"}"""

    @Test
    fun `the shop lists every upgrade, what is owned and the tokens`() = withApi(shinyCatalog = catalog) { db ->
        val ash = rich("ash", db, 12)

        assertEquals(
            """200 {"upgrades":[{"id":"cheap","group":"wild","price":5,"available":true},""" +
                """{"id":"dear","group":"battle","price":50,"available":true},""" +
                """{"id":"soon","group":"style","price":1,"available":false}],"owned":[],"shinyTokens":12}""",
            shop(ash),
        )
    }

    @Test
    fun `an upgrade is bought once with tokens and stays owned`() = withApi(shinyCatalog = catalog) { db ->
        val ash = rich("ash", db, 12)
        assertFalse(has(db, "cheap"))

        assertEquals("""200 {"owned":["cheap"],"wallet":{"pokedollars":0,"shinyTokens":7}}""", buy(ash, "cheap"))
        assertTrue(has(db, "cheap"))
        assertEquals(owned, buy(ash, "cheap"))
        assertContains(shop(ash), """"owned":["cheap"],"shinyTokens":7""")
        assertEquals(setOf("cheap"), transaction(Database.connect(db)) { shinyUpgradesOf(1) })
    }

    @Test
    fun `nothing is bought without tokens, out of sale or unknown`() = withApi(shinyCatalog = catalog) { db ->
        val ash = rich("ash", db, 12)

        assertEquals("""409 {"error":"not enough shiny tokens","code":"NOT_ENOUGH_TOKENS"}""", buy(ash, "dear"))
        assertEquals("""409 {"error":"the upgrade is not available","code":"NOT_AVAILABLE"}""", buy(ash, "soon"))
        assertEquals("""404 {"error":"upgrade not found"}""", buy(ash, "nothing"))
        assertContains(shop(ash), """"owned":[],"shinyTokens":12""")
    }

    @Test
    fun `several purchases at once charge only once`() = withApi(shinyCatalog = catalog) { db ->
        val ash = rich("ash", db, 40)

        val answers = coroutineScope { List(8) { async { buy(ash, "cheap") } }.awaitAll() }

        assertEquals(1, answers.count { it.startsWith("200 ") })
        assertEquals(7, answers.count { it == owned })
        assertContains(shop(ash), """"owned":["cheap"],"shinyTokens":35""")
    }

    @Test
    fun `the shop needs a session`() = withApi(shinyCatalog = catalog) {
        val required = """401 {"error":"login required"}"""

        assertEquals(required, client.get("/api/shiny-shop").describe())
        assertEquals(required, client.post("/api/shiny-shop/cheap/buy").describe())
    }

    @Test
    fun `resetting an account takes the upgrades away`() = withApi(shinyCatalog = catalog) { db ->
        val ash = rich("ash", db, 12)
        buy(ash, "cheap")
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        assertEquals("204", client.post("/api/admin/users/1/reset") { bearerAuth(ash) }.describe())

        assertFalse(has(db, "cheap"))
        assertContains(shop(ash), """"owned":[],"shinyTokens":0""")
    }

    @Test
    fun `the real shop has 37 upgrades that add up to 337 tokens`() {
        val real = ShinyCatalog.load().upgrades

        assertEquals(37, real.map { it.id }.distinct().size)
        assertEquals(337, real.sumOf { it.price })
        assertEquals(
            mapOf("wild" to 9, "battle" to 6, "pokemon" to 5, "daycare" to 4, "gathering" to 8, "economy" to 3, "style" to 2),
            real.groupingBy { it.group }.eachCount(),
        )
        assertTrue(real.all { it.id.length <= 32 && it.price > 0 })
        assertEquals(5.0, ShinyCatalog.load()["shiny-charm"].effect["shinyPercent"])
        assertNull(ShinyCatalog.load().find("cheap"))
    }

    private suspend fun ApplicationTestBuilder.shop(token: String) =
        client.get("/api/shiny-shop") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.buy(token: String, id: String) =
        client.post("/api/shiny-shop/$id/buy") { bearerAuth(token) }.describe()

    private fun has(db: DataSource, id: String) = transaction(Database.connect(db)) { hasShinyUpgrade(1, id) }

    /** An account with that many shiny tokens */
    private suspend fun ApplicationTestBuilder.rich(username: String, db: DataSource, tokens: Int): String {
        val token = registerAndGetToken(username)
        db.connection.use {
            it.createStatement().executeUpdate("INSERT INTO wallets (user_id, shiny_tokens) VALUES (1, $tokens)")
        }
        return token
    }
}
