package dev.pokegame.workshop

import dev.pokegame.support.bool
import dev.pokegame.support.describe
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.WalletRepository
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals

class BallThrowsRoutesTest {
    @Test
    fun `throws need a session`() = withApi {
        val expected = """401 {"error":"login required"}"""

        assertEquals(expected, client.get("/api/workshop/throws").describe())
        assertEquals(expected, equip(null, "poke-ball", "poke-ball").describe())
    }

    @Test
    fun `only the unlocked recipes are listed, with the default effect until another is put`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        assertEquals("""200 [{"ballType":"poke-ball","effectId":"poke-ball"}]""", throws(ash).describe())

        sql(dataSource, "INSERT INTO unlocked_recipes (user_id, ball_id) VALUES (1, 'great-ball')")
        buy(ash, dataSource, "ultra-ball")
        assertEquals("""200 {"ballType":"great-ball","effectId":"ultra-ball"}""", equip(ash, "great-ball", "ultra-ball").describe())

        assertEquals(
            """200 [{"ballType":"great-ball","effectId":"ultra-ball"},{"ballType":"poke-ball","effectId":"poke-ball"}]""",
            throws(ash).describe(),
        )
        // Back to the default one, which is always the user's
        assertEquals("""200 {"ballType":"great-ball","effectId":"poke-ball"}""", equip(ash, "great-ball", "poke-ball").describe())
    }

    @Test
    fun `an effect goes on a ball when both exist, the effect is the user's and the recipe is unlocked`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        sql(dataSource, "INSERT INTO unlocked_recipes (user_id, ball_id) VALUES (1, 'great-ball')")
        buy(ash, dataSource, "ultra-ball")
        val exchanges = listOf(
            "unknown effect" to equip(ash, "great-ball", "no-such-ball"),
            "unknown ball" to equip(ash, "no-such-ball", "ultra-ball"),
            "effect not owned" to equip(ash, "great-ball", "master-ball"),
            "recipe locked" to equip(ash, "ultra-ball", "ultra-ball"),
            "ok" to equip(ash, "great-ball", "ultra-ball"),
        )

        assertEquals("""
            unknown effect -> 404 {"error":"there is no such ball or effect"}
            unknown ball -> 404 {"error":"there is no such ball or effect"}
            effect not owned -> 409 {"error":"that effect is not yours"}
            recipe locked -> 409 {"error":"the recipe of that ball is locked"}
            ok -> 200 {"ballType":"great-ball","effectId":"ultra-ball"}
        """.trimIndent(), exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n"))
    }

    @Test
    fun `an effect of level 1 adds its percent to a story capture, round and as effectBonus`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        buy(ash, dataSource, "safari-ball")
        equip(ash, "poke-ball", "safari-ball")
        val money = moneyOf(ash)

        val met = postJson("/api/encounters", "{}", ash).jsonObject()
        val answer = catch(ash, met.string("encounterId"), "poke-ball").jsonObject()
        val earned = answer["earned"]!!.jsonObject
        val bonus = earned.long("effectBonus")
        val base = earned.long("pokedollars") - bonus

        assertEquals(Math.round(base * 0.25), bonus)
        assertEquals(money + earned.long("pokedollars"), answer["wallet"]!!.jsonObject.long("pokedollars"))
    }

    @Test
    fun `without a ball, with the default effect or with no effect owned the bonus is 0`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        val noBall = postJson("/api/encounters", "{}", ash).jsonObject()
        val first = catch(ash, noBall.string("encounterId"), null).jsonObject()
        assertEquals(0, first["earned"]!!.jsonObject.long("effectBonus"))

        val metAgain = postJson("/api/encounters", "{}", ash).jsonObject()
        val second = catch(ash, metAgain.string("encounterId"), "poke-ball").jsonObject()
        assertEquals(0, second["earned"]!!.jsonObject.long("effectBonus"))

        // An effect put and then lost (the cosmetic is gone) does not pay
        buy(ash, dataSource, "master-ball")
        equip(ash, "poke-ball", "master-ball")
        sql(dataSource, "DELETE FROM owned_cosmetics")
        val third = catch(ash, postJson("/api/encounters", "{}", ash).jsonObject().string("encounterId"), "poke-ball").jsonObject()
        assertEquals(0, third["earned"]!!.jsonObject.long("effectBonus"))
    }

    @Test
    fun `an effect adds to an arcade capture without touching the next reward or the cap`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        buy(ash, dataSource, "master-ball")
        equip(ash, "poke-ball", "master-ball")
        postJson("/api/arcade/games", """{"game":"circle"}""", ash)

        val plain = arcadeCapture(ash, """{}""").jsonObject()
        val boosted = arcadeCapture(ash, """{"ball":"poke-ball"}""").jsonObject()
        val plainEarned = plain["earned"]!!.jsonObject
        val earned = boosted["earned"]!!.jsonObject

        assertEquals(0, plainEarned.long("effectBonus"))
        assertEquals(50, plainEarned.long("pokedollars"))
        assertEquals(38, earned.long("effectBonus"))
        assertEquals(88, earned.long("pokedollars"))
        assertEquals(plain["nextReward"]!!.toString(), boosted["nextReward"]!!.toString())
        assertEquals(
            plain["wallet"]!!.jsonObject.long("pokedollars") + 88,
            boosted["wallet"]!!.jsonObject.long("pokedollars"),
        )
    }

    private suspend fun ApplicationTestBuilder.throws(token: String) =
        client.get("/api/workshop/throws") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.equip(token: String?, ball: String, effect: String) =
        client.put("/api/workshop/throws") {
            contentType(ContentType.Application.Json)
            token?.let { bearerAuth(it) }
            setBody("""{"ballType":"$ball","effectId":"$effect"}""")
        }

    private suspend fun ApplicationTestBuilder.catch(token: String, encounterId: String, ball: String?): HttpResponse =
        client.put("/api/captures/encounter/$encounterId") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody(if (ball == null) "{}" else """{"ball":"$ball"}""")
        }

    private suspend fun ApplicationTestBuilder.arcadeCapture(token: String, body: String) =
        postJson("/api/arcade/captures", body, token)

    private suspend fun ApplicationTestBuilder.moneyOf(token: String): Long =
        client.get("/api/wallet") { bearerAuth(token) }.jsonObject().long("pokedollars")

    /** Gives the user the money and buys the effect through the shop. */
    private suspend fun ApplicationTestBuilder.buy(token: String, dataSource: DataSource, effect: String) {
        WalletRepository(Database.connect(dataSource)).credit(1, Earnings(Money(100_000)))
        postJson("/api/shop/checkout", """{"items":[{"kind":"effect","id":"$effect","quantity":1}]}""", token)
    }

    private fun sql(dataSource: DataSource, statement: String) {
        dataSource.connection.use { it.createStatement().use { s -> s.executeUpdate(statement) } }
    }
}
