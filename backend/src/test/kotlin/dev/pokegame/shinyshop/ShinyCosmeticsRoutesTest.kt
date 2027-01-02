package dev.pokegame.shinyshop

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.describe
import dev.pokegame.support.jsonObject
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals

/** The upgrades that are only looks: who has them can wear what they give. Ash is user 1. */
class ShinyCosmeticsRoutesTest {
    private val locked = """403 {"error":"Buy it in the shiny token shop first"}"""
    private val notYours = """409 {"error":"that effect is not yours"}"""

    @Test
    fun `the iridescent theme and card cannot be chosen without the upgrade`() = withApi {
        val ash = registerAndGetToken("ash")

        assertEquals(locked, change(ash, """{"theme":"iridescent"}"""))
        assertEquals(locked, change(ash, """{"cardStyle":"iridescent"}"""))
        val me = client.get("/api/auth/me") { bearerAuth(ash) }.describe()
        assertContains(me, """"cardStyle":null""")
        assertContains(me, """"theme":null""")
    }

    @Test
    fun `the upgrade lets the account wear the iridescent theme and card`() = withApi { db ->
        val ash = withUpgrades(db, "iridescent-style")

        val worn = change(ash, """{"theme":"iridescent","cardStyle":"iridescent"}""")

        assertContains(worn, """"cardStyle":"iridescent"""")
        assertContains(worn, """"theme":"iridescent"""")
        // The other upgrade is a different one
        assertEquals(notYours, equip(ash, "sparkle-throw"))
    }

    @Test
    fun `the Sparkle goes on a ball only with its upgrade`() = withApi { db ->
        val ash = registerAndGetToken("ash")
        assertEquals(notYours, equip(ash, "sparkle-throw"))

        buy(db, ash, "sparkle-throw")

        assertEquals("""200 {"ballType":"poke-ball","effectId":"sparkle-throw"}""", equip(ash, "sparkle-throw"))
        assertEquals("""200 [{"ballType":"poke-ball","effectId":"sparkle-throw"}]""", throws(ash))
        // It does not give the theme
        assertEquals(locked, change(ash, """{"theme":"iridescent"}"""))
    }

    @Test
    fun `none of them is sold in the shop`() = withApi {
        val ash = registerAndGetToken("ash")

        val effects = client.get("/api/shop/effects") { bearerAuth(ash) }.describe()

        assertEquals(false, "sparkle-throw" in effects)
        assertEquals(false, "iridescent" in client.get("/api/prices").describe())
    }

    @Test
    fun `resetting the account goes back to the usual theme, card and throw`() = withApi { db ->
        val ash = withUpgrades(db, "iridescent-style", "sparkle-throw")
        change(ash, """{"theme":"iridescent","cardStyle":"iridescent"}""")
        equip(ash, "sparkle-throw")
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        assertEquals("204", client.post("/api/admin/users/1/reset") { bearerAuth(ash) }.describe())

        val me = client.get("/api/auth/me") { bearerAuth(ash) }.jsonObject()
        assertEquals("null", me["cardStyle"].toString())
        assertEquals("null", me["theme"].toString())
        assertEquals("ash", me.string("username"))
        assertEquals("""200 [{"ballType":"poke-ball","effectId":"poke-ball"}]""", throws(ash))
        assertEquals(locked, change(ash, """{"theme":"iridescent"}"""))
        assertEquals(notYours, equip(ash, "sparkle-throw"))
    }

    private suspend fun ApplicationTestBuilder.change(token: String, body: String) = client.patch("/api/trainer") {
        bearerAuth(token)
        contentType(ContentType.Application.Json)
        setBody(body)
    }.describe()

    private suspend fun ApplicationTestBuilder.equip(token: String, effect: String) = client.put("/api/workshop/throws") {
        bearerAuth(token)
        contentType(ContentType.Application.Json)
        setBody("""{"ballType":"poke-ball","effectId":"$effect"}""")
    }.describe()

    private suspend fun ApplicationTestBuilder.throws(token: String) =
        client.get("/api/workshop/throws") { bearerAuth(token) }.describe()

    /** Buys the upgrade with tokens just given */
    private suspend fun ApplicationTestBuilder.buy(db: DataSource, token: String, id: String) {
        db.connection.use {
            it.createStatement().executeUpdate(
                "INSERT INTO wallets (user_id, shiny_tokens) VALUES (1, 100) " +
                    "ON CONFLICT (user_id) DO UPDATE SET shiny_tokens = 100",
            )
        }
        val answer = client.post("/api/shiny-shop/$id/buy") { bearerAuth(token) }.describe()
        assertContains(answer, "200 ")
    }

    private suspend fun ApplicationTestBuilder.withUpgrades(db: DataSource, vararg ids: String): String {
        val token = registerAndGetToken("ash")
        ids.forEach { buy(db, token, it) }
        return token
    }
}
