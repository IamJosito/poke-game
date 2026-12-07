package dev.pokegame.wallet

import dev.pokegame.support.assertMatchesSnapshot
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
import kotlin.test.Test

class WalletRoutesTest {
    @Test
    fun `story captures pay by rarity, with tokens for a shiny one`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "wallet before playing" to wallet(ash),
            "capture pikachu, common" to capture(ash, 25),
            "capture metapod, uncommon" to capture(ash, 11),
            "capture bulbasaur, rare" to capture(ash, 1),
            "capture mewtwo, legendary" to capture(ash, 150),
            "capture mewtwo again, which is not kept" to capture(ash, 150),
            "capture a shiny pikachu" to capture(ash, 25, shiny = true),
            "wallet" to wallet(ash),
        )

        assertMatchesSnapshot("wallet-story-captures", describe(exchanges))
    }

    @Test
    fun `the first capture bonus is paid once, even after releasing and catching again`() = withApi {
        val ash = registerAndGetToken("ash")
        val first = capture(ash, 25).describe()
        val copyId = Regex(""""id":(\d+)""").find(client.get("/api/captures/copies") { bearerAuth(ash) }.bodyAsText())!!
            .groupValues[1]
        val exchanges = listOf(
            "first capture of pikachu" to null,
            "release that copy" to client.delete("/api/captures/copies/$copyId") { bearerAuth(ash) },
            "wallet after releasing, which pays nothing" to wallet(ash),
            "capture pikachu again" to capture(ash, 25),
            "release by species" to client.delete("/api/captures/25") { bearerAuth(ash) },
            "capture pikachu a third time" to capture(ash, 25),
            "wallet" to wallet(ash),
        )

        val described = exchanges.map { (name, response) -> "$name -> ${response?.describe() ?: first}" }
        assertMatchesSnapshot("wallet-first-capture-bonus", described.joinToString("\n"))
    }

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

        assertMatchesSnapshot("wallet-arcade-games", describe(exchanges))
    }

    @Test
    fun `a visitor's wallet is added to the account once`() = withApi {
        val ash = registerAndGetToken("ash")
        // Ash already got the bonus of Pikachu, which the visitor's wallet paid too
        capture(ash, 25)

        val first = guestCapture(25, shiny = true, token = null)
        val second = guestCapture(25, shiny = false, token = tokenOf(first))
        val third = guestCapture(1, shiny = false, token = tokenOf(second))
        val arcade = guestArcade(3, tokenOf(third))
        val token = tokenOf(arcade)
        val tampered = token.replaceFirst(token.first(), if (token.first() == 'e') 'f' else 'e')

        val exchanges = listOf(
            "guest captures a shiny pikachu" to first,
            "guest captures pikachu again" to second,
            "guest captures bulbasaur" to third,
            "guest catches the third Pokémon of an arcade game" to arcade,
            "wallet of ash before" to wallet(ash),
            "import a changed wallet" to import(ash, tampered),
            "import" to import(ash, token),
            "import the same wallet again" to import(ash, token),
            "wallet of ash after" to wallet(ash),
            "ash captures bulbasaur, whose bonus came with the wallet" to capture(ash, 1),
        )

        assertMatchesSnapshot("wallet-guest-import", describe(exchanges))
    }

    @Test
    fun `visitors cannot make up a wallet or send nonsense`() = withApi {
        val forged = testGuestWallets.sign(GuestWallet(UUID.randomUUID(), Money(1_000_000), emptySet()))
            .substringBefore('.') + ".c2lnbmF0dXJl"
        val exchanges = listOf(
            "capture with a made up token" to postJson("/api/guest-wallet/captures", """{"pokemonId":25,"token":"$forged"}"""),
            "capture with an unknown species" to postJson("/api/guest-wallet/captures", """{"pokemonId":0}"""),
            "arcade with a made up token" to postJson("/api/guest-wallet/arcade", """{"captures":1,"token":"not-a-token"}"""),
            "arcade with too many captures" to postJson("/api/guest-wallet/arcade", """{"captures":1001}"""),
            "arcade with no captures" to postJson("/api/guest-wallet/arcade", """{"captures":0}"""),
        )

        assertMatchesSnapshot("wallet-guest-rejected", describe(exchanges))
    }

    @Test
    fun `the wallet needs a valid session`() = withApi {
        val exchanges = listOf(
            "wallet without token" to client.get("/api/wallet"),
            "import without token" to postJson("/api/wallet/import", """{"token":"x"}"""),
            "finish an arcade game without token" to client.post("/api/arcade/finish"),
            "wallet with unknown token" to wallet("not-a-token"),
        )

        assertMatchesSnapshot("wallet-without-session", describe(exchanges))
    }

    private suspend fun ApplicationTestBuilder.wallet(token: String) =
        client.get("/api/wallet") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.capture(token: String, pokemonId: Int, shiny: Boolean = false) =
        client.put("/api/captures/$pokemonId" + if (shiny) "?shiny=true" else "") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.arcadeCapture(token: String) =
        client.post("/api/arcade/captures") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.escape(token: String) =
        client.post("/api/arcade/escapes") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.finish(token: String) =
        client.post("/api/arcade/finish") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.import(token: String, wallet: String) =
        postJson("/api/wallet/import", """{"token":"$wallet"}""", token)

    private suspend fun ApplicationTestBuilder.guestCapture(pokemonId: Int, shiny: Boolean, token: String?) =
        postJson(
            "/api/guest-wallet/captures",
            """{"pokemonId":$pokemonId,"shiny":$shiny${token?.let { ""","token":"$it"""" } ?: ""}}""",
        )

    private suspend fun ApplicationTestBuilder.guestArcade(captures: Int, token: String) =
        postJson("/api/guest-wallet/arcade", """{"captures":$captures,"token":"$token"}""")

    private suspend fun tokenOf(response: HttpResponse) =
        checkNotNull(guestTokenPattern.find(response.bodyAsText())).groupValues[1]

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe().maskGuestToken()}" }.joinToString("\n")
}

private val guestTokenPattern = Regex(""""token":"([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"""")

/** Guest wallets carry a random id, so snapshots show a placeholder instead. */
private fun String.maskGuestToken() = replace(guestTokenPattern, "\"token\":\"<wallet>\"")
