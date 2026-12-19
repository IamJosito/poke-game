package dev.pokegame.wallet

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.testGuestWallets
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.server.testing.ApplicationTestBuilder
import java.util.UUID
import kotlin.test.assertEquals
import kotlin.test.assertTrue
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
            capture -> 201 {"score":{"captures":1,"streak":1,"bestStreak":1},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":50,"shinyTokens":0},"reputationGained":3,"reputation":{"level":1,"points":3,"next":100,"locked":false,"saved":0},"nextReward":50,"personalBest":0,"newRecord":false}
            escape after one capture -> 200 {"score":{"captures":1,"streak":0,"bestStreak":1},"wallet":{"pokedollars":50,"shinyTokens":0},"captures":1,"earned":50,"cap":500,"position":null,"personalBest":0,"newRecord":false}
            first capture of the next game -> 201 {"score":{"captures":2,"streak":1,"bestStreak":1},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":100,"shinyTokens":0},"reputationGained":3,"reputation":{"level":1,"points":6,"next":100,"locked":false,"saved":0},"nextReward":50,"personalBest":0,"newRecord":false}
            tenth capture of the game, the last that pays -> 201 {"score":{"captures":11,"streak":10,"bestStreak":10},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":550,"shinyTokens":0},"reputationGained":5,"reputation":{"level":1,"points":45,"next":100,"locked":false,"saved":0},"nextReward":0,"personalBest":0,"newRecord":false}
            eleventh capture, which pays nothing -> 201 {"score":{"captures":12,"streak":11,"bestStreak":11},"earned":{"pokedollars":0,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":false,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":550,"shinyTokens":0},"reputationGained":6,"reputation":{"level":1,"points":51,"next":100,"locked":false,"saved":0},"nextReward":0,"personalBest":0,"newRecord":false}
            finish -> 200 {"score":{"captures":12,"streak":0,"bestStreak":11},"wallet":{"pokedollars":550,"shinyTokens":0},"captures":11,"earned":500,"cap":500,"position":null,"personalBest":0,"newRecord":false}
            first capture after leaving, which pays again -> 201 {"score":{"captures":13,"streak":1,"bestStreak":11},"earned":{"pokedollars":50,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":true,"berryBonus":0,"effectBonus":0},"wallet":{"pokedollars":600,"shinyTokens":0},"reputationGained":3,"reputation":{"level":1,"points":54,"next":100,"locked":false,"saved":0},"nextReward":50,"personalBest":0,"newRecord":false}
            wallet -> 200 {"pokedollars":600,"shinyTokens":0}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a visitor is told what the next capture of their game pays`() = withApi {
        val first = postJson("/api/guest-wallet/arcade", """{"captures":1}""").bodyAsText()
        val ninth = postJson("/api/guest-wallet/arcade", """{"captures":9}""").bodyAsText()
        val tenth = postJson("/api/guest-wallet/arcade", """{"captures":10}""").bodyAsText()

        assertTrue(first.endsWith(""","nextReward":50}"""), first)
        assertTrue(ninth.endsWith(""","nextReward":50}"""), ninth)
        assertTrue(tenth.endsWith(""","nextReward":0}"""), tenth)
    }

    @Test
    fun `visitors cannot make up a wallet or send nonsense`() = withApi {
        val forged = testGuestWallets.sign(GuestWallet(UUID.randomUUID(), Money(1_000_000), emptySet()))
            .substringBefore('.') + ".c2lnbmF0dXJl"
        val exchanges = listOf(
            "arcade with a made up token" to postJson("/api/guest-wallet/arcade", """{"captures":1,"token":"not-a-token"}"""),
            "arcade with too many captures" to postJson("/api/guest-wallet/arcade", """{"captures":1001}"""),
            "arcade with no captures" to postJson("/api/guest-wallet/arcade", """{"captures":0}"""),
        )

        assertEquals("""
            arcade with a made up token -> 400 {"error":"token is not a wallet signed by this server"}
            arcade with too many captures -> 400 {"error":"captures must be between 1 and 1000"}
            arcade with no captures -> 400 {"error":"captures must be between 1 and 1000"}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `the wallet needs a valid session`() = withApi {
        val exchanges = listOf(
            "wallet without token" to client.get("/api/wallet"),
            "import without token" to postJson("/api/wallet/import", """{"token":"x"}"""),
            "finish an arcade game without token" to client.post("/api/arcade/finish"),
            "wallet with unknown token" to wallet("not-a-token"),
        )

        assertEquals("""
            wallet without token -> 401 {"error":"login required"}
            import without token -> 401 {"error":"login required"}
            finish an arcade game without token -> 401 {"error":"login required"}
            wallet with unknown token -> 401 {"error":"login required"}
        """.trimIndent(), describe(exchanges))
    }

    private suspend fun ApplicationTestBuilder.wallet(token: String) =
        client.get("/api/wallet") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.arcadeCapture(token: String) =
        client.post("/api/arcade/captures") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.escape(token: String) =
        client.post("/api/arcade/escapes") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.finish(token: String) =
        client.post("/api/arcade/finish") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.import(token: String, wallet: String) =
        postJson("/api/wallet/import", """{"token":"$wallet"}""", token)

    private suspend fun ApplicationTestBuilder.guestArcade(captures: Int, token: String) =
        postJson("/api/guest-wallet/arcade", """{"captures":$captures,"token":"$token"}""")

    private suspend fun tokenOf(response: HttpResponse) =
        checkNotNull(guestTokenPattern.find(response.bodyAsText())).groupValues[1]

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe().maskGuestToken()}" }.joinToString("\n")
}

private val guestTokenPattern = Regex(""""token":"([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"""")

/** Guest wallets carry a random id, so tests compare a placeholder instead. */
private fun String.maskGuestToken() = replace(guestTokenPattern, "\"token\":\"<wallet>\"")
