package dev.pokegame.wallet

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.statement.HttpResponse
import io.ktor.server.testing.ApplicationTestBuilder
import kotlin.test.assertEquals
import kotlin.test.Test

class WalletRoutesTest {
    @Test
    fun `each arcade capture pays at once, up to the most a game pays`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = buildList {
            add("finish without captures" to finish(ash))
            add("capture" to arcadeCapture(ash))
            add("escape after one capture" to escape(ash))
            add("first capture of the next game" to arcadeCapture(ash))
            repeat(8) { arcadeCapture(ash) }
            add("tenth capture of the game, the last that pays" to arcadeCapture(ash))
            add("eleventh capture, which pays nothing" to arcadeCapture(ash))
            add("finish" to finish(ash))
            add("first capture after leaving, which pays again" to arcadeCapture(ash))
            add("wallet" to wallet(ash))
        }

        assertEquals("""
            finish without captures -> 200 {"score":{"captures":0,"streak":0,"bestStreak":0},"wallet":{"pokedollars":0,"shinyTokens":0},"captures":0,"earned":0,"cap":500,"position":null,"personalBest":0,"newRecord":false}
            capture -> 201 {"score":{"captures":1,"streak":1,"bestStreak":1},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":50,"shinyTokens":0},"reputationGained":4,"reputation":{"level":1,"points":4,"next":100},"reputationBoost":{"multiplier":15,"streak":1,"tierUp":false},"nextReward":50,"personalBest":0,"newRecord":false}
            escape after one capture -> 200 {"score":{"captures":1,"streak":0,"bestStreak":1},"wallet":{"pokedollars":50,"shinyTokens":0},"captures":1,"earned":50,"cap":500,"position":null,"personalBest":0,"newRecord":false}
            first capture of the next game -> 201 {"score":{"captures":2,"streak":1,"bestStreak":1},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":100,"shinyTokens":0},"reputationGained":4,"reputation":{"level":1,"points":8,"next":100},"reputationBoost":{"multiplier":15,"streak":1,"tierUp":false},"nextReward":50,"personalBest":0,"newRecord":false}
            tenth capture of the game, the last that pays -> 201 {"score":{"captures":11,"streak":10,"bestStreak":10},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":550,"shinyTokens":0},"reputationGained":8,"reputation":{"level":1,"points":63,"next":100},"reputationBoost":{"multiplier":30,"streak":10,"tierUp":true},"nextReward":0,"personalBest":0,"newRecord":false}
            eleventh capture, which pays nothing -> 201 {"score":{"captures":12,"streak":11,"bestStreak":11},"earned":{"pokedollars":0,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":false,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":550,"shinyTokens":0},"reputationGained":8,"reputation":{"level":1,"points":71,"next":100},"reputationBoost":{"multiplier":30,"streak":11,"tierUp":false},"nextReward":0,"personalBest":0,"newRecord":false}
            finish -> 200 {"score":{"captures":12,"streak":0,"bestStreak":11},"wallet":{"pokedollars":550,"shinyTokens":0},"captures":11,"earned":500,"cap":500,"position":null,"personalBest":0,"newRecord":false}
            first capture after leaving, which pays again -> 201 {"score":{"captures":13,"streak":1,"bestStreak":11},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":600,"shinyTokens":0},"reputationGained":4,"reputation":{"level":1,"points":75,"next":100},"reputationBoost":{"multiplier":15,"streak":1,"tierUp":false},"nextReward":50,"personalBest":0,"newRecord":false}
            wallet -> 200 {"pokedollars":600,"shinyTokens":0}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `the wallet needs a valid session`() = withApi {
        val exchanges = listOf(
            "wallet without token" to client.get("/api/wallet"),
            "finish an arcade game without token" to client.post("/api/arcade/finish"),
            "wallet with unknown token" to wallet("not-a-token"),
        )

        assertEquals("""
            wallet without token -> 401 {"error":"login required"}
            finish an arcade game without token -> 401 {"error":"login required"}
            wallet with unknown token -> 401 {"error":"login required"}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `nothing gives a visitor money or items, nor takes theirs to an account`() = withApi {
        val ash = registerAndGetToken("ash")
        val removed = listOf(
            "/api/guest-wallet/arcade" to """{"captures":1}""",
            "/api/guest-wallet/inventory" to "{}",
            "/api/guest-wallet/berries" to """{"berry":"cheri-berry"}""",
            "/api/guest-wallet/throws" to """{"ball":"poke-ball"}""",
            "/api/guest-wallet/discard" to """{"itemId":"poke-ball","quantity":1}""",
            "/api/guest-wallet/rescue" to "{}",
            "/api/guest-wallet/checkout" to """{"items":[{"kind":"ball","id":"poke-ball","quantity":1}]}""",
            "/api/wallet/import" to """{"token":"x"}""",
            "/api/captures/import" to """{"copies":[{"seal":"x"}]}""",
        )

        for ((path, body) in removed) {
            for (token in listOf(null, ash)) {
                assertEquals(404, postJson(path, body, token).status.value, "$path as ${token?.let { "ash" }}")
            }
        }
        assertEquals("""200 {"pokedollars":0,"shinyTokens":0}""", wallet(ash).describe())
    }

    private suspend fun ApplicationTestBuilder.wallet(token: String) =
        client.get("/api/wallet") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.arcadeCapture(token: String) =
        client.post("/api/arcade/captures") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.escape(token: String) =
        client.post("/api/arcade/escapes") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.finish(token: String) =
        client.post("/api/arcade/finish") { bearerAuth(token) }

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n")
}
