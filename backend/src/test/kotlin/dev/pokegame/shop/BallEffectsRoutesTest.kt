package dev.pokegame.shop

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.WalletRepository
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.jdbc.Database
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals

class BallEffectsRoutesTest {
    @Test
    fun `the effects list needs a session and has 38 rows with the default one owned`() = withApi {
        assertEquals("""401 {"error":"login required"}""", client.get("/api/shop/effects").describe())
        val ash = registerAndGetToken("ash")

        val rows = Json.parseToJsonElement(effects(ash)).jsonArray.map { it.jsonObject }

        assertEquals(38, rows.size)
        assertEquals(
            """{"id":"poke-ball","ball":"poke-ball","level":0,"price":0,"owned":true}""",
            rows.first().toString(),
        )
        assertEquals(
            """{"id":"ultra-ball","ball":"ultra-ball","level":2,"price":15000,"owned":false}""",
            rows[2].toString(),
        )
        assertEquals(1, rows.count { it.getValue("owned").jsonPrimitive.content == "true" })
    }

    @Test
    fun `an effect is bought once, a free one is got for nothing and money is checked`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 20_000)
        val exchanges = listOf(
            "buy level 3 without enough money" to checkout(ash, effect("master-ball")),
            "buy level 2" to checkout(ash, effect("ultra-ball")),
            "buy it again" to checkout(ash, effect("ultra-ball")),
            "get a free one" to checkout(ash, effect("great-ball")),
            "the default one is not sold" to checkout(ash, effect("poke-ball")),
            "an effect that does not exist" to checkout(ash, effect("no-such-ball")),
            "two units" to checkout(ash, """[{"kind":"effect","id":"safari-ball","quantity":2}]"""),
        )

        assertEquals("""
            buy level 3 without enough money -> 402 {"error":"The cart costs 30000 pokédollars, more than there is"}
            buy level 2 -> 200 {"charged":15000,"gifts":[],"wallet":{"pokedollars":5000,"shinyTokens":0},"inventory":{"pokeballs":[],"berries":[],"cosmetics":["effect:ultra-ball"],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            buy it again -> 409 {"error":"A cosmetic in the cart is already yours"}
            get a free one -> 200 {"charged":0,"gifts":[],"wallet":{"pokedollars":5000,"shinyTokens":0},"inventory":{"pokeballs":[],"berries":[],"cosmetics":["effect:great-ball","effect:ultra-ball"],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            the default one is not sold -> 400 {"error":"poke-ball is not sold"}
            an effect that does not exist -> 400 {"error":"no-such-ball is not sold"}
            two units -> 400 {"error":"a cosmetic is bought once"}
        """.trimIndent(), exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n"))

        val owned = Json.parseToJsonElement(effects(ash)).jsonArray
            .filter { it.jsonObject.getValue("owned").jsonPrimitive.content == "true" }
            .map { it.jsonObject.getValue("id").jsonPrimitive.content }
        assertEquals(listOf("poke-ball", "great-ball", "ultra-ball"), owned)
    }

    @Test
    fun `a visitor cannot buy an effect`() = withApi {
        val response = postJson("/api/guest-wallet/checkout", """{"items":${effect("great-ball")}}""")

        assertEquals("""400 {"error":"throw effects need an account"}""", response.describe())
    }

    private fun effect(id: String) = """[{"kind":"effect","id":"$id","quantity":1}]"""

    private suspend fun ApplicationTestBuilder.effects(token: String) =
        client.get("/api/shop/effects") { bearerAuth(token) }.bodyAsText()

    private suspend fun ApplicationTestBuilder.checkout(token: String, items: String) =
        postJson("/api/shop/checkout", """{"items":$items}""", token)

    private suspend fun pay(dataSource: DataSource, pokedollars: Long) {
        WalletRepository(Database.connect(dataSource)).credit(1, Earnings(Money(pokedollars)))
    }
}
