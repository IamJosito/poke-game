package dev.pokegame.arcade

import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.describe
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlin.test.Test

class ArcadeRoutesTest {
    @Test
    fun `the server counts captures and the streak, which an escape ends`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "escape before capturing" to escape(ash),
            "capture" to capture(ash),
            "capture" to capture(ash),
            "capture" to capture(ash),
            "escape" to escape(ash),
            "capture" to capture(ash),
            "ranking" to ranking(ash),
        )

        assertMatchesSnapshot("arcade-captures-and-streak", describe(exchanges))
    }

    @Test
    fun `the ranking orders by captures and then by best streak`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        val brock = registerAndGetToken("brock")
        val gary = registerAndGetToken("gary")
        repeat(3) { capture(ash) }
        escape(ash)
        repeat(2) { capture(ash) }
        repeat(2) { capture(misty) }
        capture(misty)
        escape(misty)
        repeat(5) { capture(brock) }
        escape(brock)
        // The same captures and streak as misty: who has been playing longer stays above
        repeat(3) { capture(gary) }
        patch(misty, """{"trainerSprite":"leaf-gen3","cardStyle":"classic"}""")

        val exchanges = listOf(
            "ash" to ranking(ash),
            "gary" to ranking(gary),
        )

        assertMatchesSnapshot("arcade-ranking-order", describe(exchanges))
    }

    @Test
    fun `a user without captures is not in the ranking yet`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        capture(misty)

        val exchanges = listOf(
            "ash" to ranking(ash),
            "misty" to ranking(misty),
        )

        assertMatchesSnapshot("arcade-ranking-without-captures", describe(exchanges))
    }

    @Test
    fun `the arcade needs a valid session`() = withApi {
        val exchanges = listOf(
            "capture without token" to client.post("/api/arcade/captures"),
            "escape without token" to client.post("/api/arcade/escapes"),
            "ranking without token" to client.get("/api/arcade/ranking"),
            "capture with unknown token" to capture("not-a-token"),
            "ranking with unknown token" to ranking("not-a-token"),
        )

        assertMatchesSnapshot("arcade-without-session", describe(exchanges))
    }

    private suspend fun ApplicationTestBuilder.capture(token: String) =
        client.post("/api/arcade/captures") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.escape(token: String) =
        client.post("/api/arcade/escapes") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.ranking(token: String) =
        client.get("/api/arcade/ranking") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.patch(token: String, body: String) =
        client.patch("/api/trainer") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody(body)
        }

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n")
}
