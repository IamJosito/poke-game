package dev.pokegame.arcade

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
import kotlin.test.assertEquals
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

        assertEquals("""
            escape before capturing -> 200 {"score":{"captures":0,"streak":0,"bestStreak":0},"earned":{"pokedollars":0,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":false,"berryBonus":0},"wallet":{"pokedollars":0,"shinyTokens":0}}
            capture -> 201 {"score":{"captures":1,"streak":1,"bestStreak":1},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0},"wallet":{"pokedollars":50,"shinyTokens":0},"reputationGained":3,"reputation":{"level":1,"points":3,"next":100,"locked":false,"saved":0}}
            capture -> 201 {"score":{"captures":2,"streak":2,"bestStreak":2},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0},"wallet":{"pokedollars":100,"shinyTokens":0},"reputationGained":3,"reputation":{"level":1,"points":6,"next":100,"locked":false,"saved":0}}
            capture -> 201 {"score":{"captures":3,"streak":3,"bestStreak":3},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0},"wallet":{"pokedollars":150,"shinyTokens":0},"reputationGained":4,"reputation":{"level":1,"points":10,"next":100,"locked":false,"saved":0}}
            escape -> 200 {"score":{"captures":3,"streak":0,"bestStreak":3},"earned":{"pokedollars":0,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":false,"berryBonus":0},"wallet":{"pokedollars":150,"shinyTokens":0}}
            capture -> 201 {"score":{"captures":4,"streak":1,"bestStreak":3},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0},"wallet":{"pokedollars":200,"shinyTokens":0},"reputationGained":3,"reputation":{"level":1,"points":13,"next":100,"locked":false,"saved":0}}
            ranking -> 200 {"top":[{"rank":1,"username":"ash","trainerSprite":null,"cardStyle":null,"captures":4,"bestStreak":3}],"me":{"rank":1,"username":"ash","trainerSprite":null,"cardStyle":null,"captures":4,"bestStreak":3}}
        """.trimIndent(), describe(exchanges))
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

        assertEquals("""
            ash -> 200 {"top":[{"rank":1,"username":"brock","trainerSprite":null,"cardStyle":null,"captures":5,"bestStreak":5},{"rank":2,"username":"ash","trainerSprite":null,"cardStyle":null,"captures":5,"bestStreak":3},{"rank":3,"username":"misty","trainerSprite":"leaf-gen3","cardStyle":"classic","captures":3,"bestStreak":3},{"rank":4,"username":"gary","trainerSprite":null,"cardStyle":null,"captures":3,"bestStreak":3}],"me":{"rank":2,"username":"ash","trainerSprite":null,"cardStyle":null,"captures":5,"bestStreak":3}}
            gary -> 200 {"top":[{"rank":1,"username":"brock","trainerSprite":null,"cardStyle":null,"captures":5,"bestStreak":5},{"rank":2,"username":"ash","trainerSprite":null,"cardStyle":null,"captures":5,"bestStreak":3},{"rank":3,"username":"misty","trainerSprite":"leaf-gen3","cardStyle":"classic","captures":3,"bestStreak":3},{"rank":4,"username":"gary","trainerSprite":null,"cardStyle":null,"captures":3,"bestStreak":3}],"me":{"rank":4,"username":"gary","trainerSprite":null,"cardStyle":null,"captures":3,"bestStreak":3}}
        """.trimIndent(), describe(exchanges))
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

        assertEquals("""
            ash -> 200 {"top":[{"rank":1,"username":"misty","trainerSprite":null,"cardStyle":null,"captures":1,"bestStreak":1}],"me":null}
            misty -> 200 {"top":[{"rank":1,"username":"misty","trainerSprite":null,"cardStyle":null,"captures":1,"bestStreak":1}],"me":{"rank":1,"username":"misty","trainerSprite":null,"cardStyle":null,"captures":1,"bestStreak":1}}
        """.trimIndent(), describe(exchanges))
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

        assertEquals("""
            capture without token -> 401 {"error":"login required"}
            escape without token -> 401 {"error":"login required"}
            ranking without token -> 401 {"error":"login required"}
            capture with unknown token -> 401 {"error":"login required"}
            ranking with unknown token -> 401 {"error":"login required"}
        """.trimIndent(), describe(exchanges))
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
