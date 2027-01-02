package dev.pokegame.reputation

import dev.pokegame.support.describe
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.rarityOf
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import javax.sql.DataSource

class ReputationRoutesTest {
    @Test
    fun `a new user starts at level 1 and a session is required`() = withApi {
        val ash = registerAndGetToken("ash")

        assertEquals(
            """200 {"level":1,"points":0,"next":100}""",
            client.get("/api/reputation") { bearerAuth(ash) }.describe(),
        )
        assertEquals("""401 {"error":"login required"}""", client.get("/api/reputation").describe())
        assertEquals("""401 {"error":"login required"}""", client.post("/api/reputation/streak/reset").describe())
    }

    @Test
    fun `the level goes past 12`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.execute("INSERT INTO reputation (user_id, level, points) SELECT id, 12, 209 FROM users")

        val caught = client.post("/api/arcade/captures") { bearerAuth(ash) }.jsonObject()

        // 4 points: one passes level 12 and three are left inside level 13
        assertEquals("""{"level":13,"points":3,"next":220}""", caught["reputation"].toString())
    }

    @Test
    fun `an arcade capture gives a quarter of the points of its species`() = withApi {
        val ash = registerAndGetToken("ash")

        // Mewtwo is legendary: a quarter of 100 by 1.5, the multiplier without a streak, rounded up
        val legendary = postJson("/api/arcade/captures", """{"pokemonId":150}""", ash).jsonObject()
        // Without a body it is paid as a common one: ceil(10 / 4 * 1.5) = 4
        val common = client.post("/api/arcade/captures") { bearerAuth(ash) }.jsonObject()

        assertEquals(38, legendary.int("reputationGained"))
        assertEquals(4, common.int("reputationGained"))
        val reputation = common["reputation"] as JsonObject
        assertEquals(1, reputation.int("level"))
        assertEquals(42, reputation.int("points"))
        assertEquals(42, (client.get("/api/reputation") { bearerAuth(ash) }.jsonObject()).int("points"))
    }

    @Test
    fun `leaving or losing an arcade game ends the streak`() = withApi {
        val ash = registerAndGetToken("ash")
        repeat(2) { client.post("/api/arcade/captures") { bearerAuth(ash) } }

        val finished = client.post("/api/arcade/finish") { bearerAuth(ash) }.jsonObject()
        val next = client.post("/api/arcade/captures") { bearerAuth(ash) }.jsonObject()

        assertEquals(0, (finished["score"] as JsonObject).int("streak"))
        assertNull(finished["reputation"])
        assertEquals(1, (next["score"] as JsonObject).int("streak"))
    }

    @Test
    fun `the story streak grows with each capture, resets on demand and by playing the arcade`() = withApi {
        val ash = registerAndGetToken("ash")

        val first = catch(ash)
        val second = catch(ash)
        assertEquals(expected(first, 1), first.int("reputationGained"))
        assertEquals(expected(second, 2), second.int("reputationGained"))

        assertEquals(HttpStatusCode.NoContent, client.post("/api/reputation/streak/reset") { bearerAuth(ash) }.status)
        val afterReset = catch(ash)
        assertEquals(expected(afterReset, 1), afterReset.int("reputationGained"))

        client.post("/api/arcade/captures") { bearerAuth(ash) }
        val afterArcade = catch(ash)
        assertEquals(expected(afterArcade, 1), afterArcade.int("reputationGained"))
    }

    @Test
    fun `a visitor catches without reputation fields`() = withApi {
        val met = postJson("/api/encounters", "{}").jsonObject()
        val id = (met["encounterId"] as JsonPrimitive).content
        val guestId = (met["guestId"] as JsonPrimitive).content

        val caught = postJsonPut("/api/captures/encounter/$id", """{"guestId":"$guestId"}""").jsonObject()

        assertNull(caught["reputationGained"])
        assertNull(caught["reputation"])
    }

    private fun DataSource.execute(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private suspend fun ApplicationTestBuilder.postJsonPut(path: String, body: String): HttpResponse =
        client.put(path) {
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    /** The points the capture should give: the rarity of what was met and the streak after it. */
    private fun expected(caught: JsonObject, streak: Int): Int {
        val pokemonId = caught.int("pokemonIdMet")
        return capturePoints(rarityOf(pokemonId), captureBoost(streak))
    }

    /** Meets and catches a wild Pokémon, adding the species met to the answer. */
    private suspend fun ApplicationTestBuilder.catch(token: String): JsonObject {
        val met = postJson("/api/encounters", "{}", token).jsonObject()
        val id = (met["encounterId"] as JsonPrimitive).content
        val answer = client.put("/api/captures/encounter/$id") { bearerAuth(token) }.jsonObject()
        assertNotNull(answer["reputation"])
        return JsonObject(answer + ("pokemonIdMet" to met["pokemonId"]!!))
    }
}
