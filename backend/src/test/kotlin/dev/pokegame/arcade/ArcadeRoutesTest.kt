package dev.pokegame.arcade

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.test.Test

class ArcadeRoutesTest {
    @Test
    fun `a game counts its streak and record, and sums itself up when a Pokemon gets away`() = withApi {
        val ash = registerAndGetToken("ash")

        assertEquals(
            """200 {"score":{"captures":0,"streak":0,"bestStreak":0},"nextReward":50,"personalBest":0,"newRecord":false}""",
            start(ash, "memory").describe(),
        )
        assertCapture(capture(ash), streak = 1, nextReward = 50, personalBest = 1, newRecord = true)
        assertCapture(capture(ash), streak = 2, nextReward = 50, personalBest = 2, newRecord = true)
        assertEquals(
            """200 {"score":{"captures":2,"streak":0,"bestStreak":2},"wallet":{"pokedollars":100,"shinyTokens":0},"captures":2,"earned":100,"cap":500,"position":1,"personalBest":2,"newRecord":true}""",
            escape(ash).describe(),
        )

        // The next game has not beaten the record until it goes past it
        assertEquals(
            """200 {"score":{"captures":2,"streak":0,"bestStreak":2},"nextReward":50,"personalBest":2,"newRecord":false}""",
            start(ash, "memory").describe(),
        )
        assertCapture(capture(ash), streak = 1, nextReward = 50, personalBest = 2, newRecord = false)
        assertCapture(capture(ash), streak = 2, nextReward = 50, personalBest = 2, newRecord = false)
        assertCapture(capture(ash), streak = 3, nextReward = 50, personalBest = 3, newRecord = true)
        assertEquals(
            """200 {"score":{"captures":5,"streak":0,"bestStreak":3},"wallet":{"pokedollars":250,"shinyTokens":0},"captures":3,"earned":150,"cap":500,"position":1,"personalBest":3,"newRecord":true}""",
            finish(ash).describe(),
        )

        // A game that has already ended has nothing to sum up
        assertEquals(
            """200 {"score":{"captures":5,"streak":0,"bestStreak":3},"wallet":{"pokedollars":250,"shinyTokens":0},"captures":0,"earned":0,"cap":500,"position":null,"personalBest":0,"newRecord":false}""",
            escape(ash).describe(),
        )
    }

    @Test
    fun `the pay stops at the cap of a game and starting another one begins again`() = withApi {
        val ash = registerAndGetToken("ash")
        start(ash, "circle")
        repeat(9) { capture(ash) }

        assertCapture(capture(ash), streak = 10, nextReward = 0, personalBest = 10, newRecord = true)
        assertCapture(capture(ash), streak = 11, nextReward = 0, personalBest = 11, newRecord = true)
        assertEquals(
            """200 {"score":{"captures":11,"streak":0,"bestStreak":11},"nextReward":50,"personalBest":11,"newRecord":false}""",
            start(ash, "circle").describe(),
        )
        assertCapture(capture(ash), streak = 1, nextReward = 50, personalBest = 11, newRecord = false)
    }

    @Test
    fun `a capture without a started game is paid but holds no record`() = withApi {
        val ash = registerAndGetToken("ash")

        assertCapture(capture(ash), streak = 1, nextReward = 50, personalBest = 0, newRecord = false)
        assertEquals(
            """200 {"score":{"captures":1,"streak":0,"bestStreak":1},"wallet":{"pokedollars":50,"shinyTokens":0},"captures":1,"earned":50,"cap":500,"position":null,"personalBest":0,"newRecord":false}""",
            escape(ash).describe(),
        )
        assertEquals("""200 {"entries":[],"me":null}""", ranking(ash, "circle").describe())
    }

    @Test
    fun `each minigame has its own ranking, by best streak and then by who signed up first`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        val brock = registerAndGetToken("brock")
        play(ash, "circle", 2)
        play(misty, "circle", 3)
        play(brock, "circle", 2)
        play(brock, "reflex", 1)
        patch(misty, """{"trainerSprite":"leaf-gen3","cardStyle":"classic"}""")

        val exchanges = listOf(
            "circle" to ranking(brock, "circle"),
            "reflex" to ranking(ash, "reflex"),
            "memory" to ranking(ash, "memory"),
        )

        assertEquals("""
            circle -> 200 {"entries":[{"position":1,"username":"misty","trainerSprite":"leaf-gen3","cardStyle":"classic","bestStreak":3},{"position":2,"username":"ash","trainerSprite":null,"cardStyle":null,"bestStreak":2},{"position":3,"username":"brock","trainerSprite":null,"cardStyle":null,"bestStreak":2}],"me":{"position":3,"username":"brock","trainerSprite":null,"cardStyle":null,"bestStreak":2}}
            reflex -> 200 {"entries":[{"position":1,"username":"brock","trainerSprite":null,"cardStyle":null,"bestStreak":1}],"me":null}
            memory -> 200 {"entries":[],"me":null}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `an unknown or missing minigame is rejected`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "start unknown" to start(ash, "chess"),
            "start upper case" to start(ash, "CIRCLE"),
            "start without game" to postJson("/api/arcade/games", "{}", ash),
            "start without body" to client.post("/api/arcade/games") { bearerAuth(ash) },
            "ranking unknown" to ranking(ash, "chess"),
            "ranking without game" to client.get("/api/arcade/ranking") { bearerAuth(ash) },
        )

        val error = """400 {"error":"game must be one of circle, memory, reflex, battle"}"""
        assertEquals(
            exchanges.joinToString("\n") { "${it.first} -> $error" },
            describe(exchanges),
        )
    }

    @Test
    fun `the arcade needs a valid session`() = withApi {
        val exchanges = listOf(
            "start without token" to postJson("/api/arcade/games", """{"game":"circle"}"""),
            "capture without token" to client.post("/api/arcade/captures"),
            "escape without token" to client.post("/api/arcade/escapes"),
            "ranking without token" to client.get("/api/arcade/ranking"),
            "capture with unknown token" to capture("not-a-token"),
            "ranking with unknown token" to ranking("not-a-token", "circle"),
        )

        assertEquals("""
            start without token -> 401 {"error":"login required"}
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

    private suspend fun ApplicationTestBuilder.ranking(token: String, game: String) =
        client.get("/api/arcade/ranking?game=$game") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.start(token: String, game: String) =
        postJson("/api/arcade/games", """{"game":"$game"}""", token)

    private suspend fun ApplicationTestBuilder.finish(token: String) =
        client.post("/api/arcade/finish") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.play(token: String, game: String, captures: Int) {
        start(token, game)
        repeat(captures) { capture(token) }
        finish(token)
    }

    private suspend fun assertCapture(
        response: HttpResponse,
        streak: Int,
        nextReward: Int,
        personalBest: Int,
        newRecord: Boolean,
    ) {
        assertEquals(HttpStatusCode.Created, response.status)
        val body = response.bodyAsText()
        assertTrue(""""streak":$streak,""" in body, body)
        assertTrue(body.endsWith(""""nextReward":$nextReward,"personalBest":$personalBest,"newRecord":$newRecord}"""), body)
    }

    private suspend fun ApplicationTestBuilder.patch(token: String, body: String) =
        client.patch("/api/trainer") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody(body)
        }

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n")
}
