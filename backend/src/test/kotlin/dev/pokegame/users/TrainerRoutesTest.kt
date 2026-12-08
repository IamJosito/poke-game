package dev.pokegame.users

import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.describe
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlin.test.Test

class TrainerRoutesTest {
    @Test
    fun `users change their own trainer, one thing at a time`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")

        val exchanges = listOf(
            "new user" to me(ash),
            "choose sprite" to change(ash, """{"trainerSprite":"leaf-gen3"}"""),
            "choose style" to change(ash, """{"cardStyle":"classic"}"""),
            "both" to change(ash, """{"trainerSprite":"red","cardStyle":"midnight"}"""),
            "choose language" to change(ash, """{"language":"es"}"""),
            "choose the free theme" to change(ash, """{"theme":"kanto"}"""),
            "stored" to me(ash),
            "other user" to me(misty),
        )

        assertMatchesSnapshot("trainer-appearance", exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
    }

    @Test
    fun `invalid changes are rejected`() = withApi {
        val ash = registerAndGetToken("ash")

        val exchanges = listOf(
            "nothing" to change(ash, "{}"),
            "sprite with a path" to change(ash, """{"trainerSprite":"../red"}"""),
            "empty style" to change(ash, """{"cardStyle":""}"""),
            "too long style" to change(ash, """{"cardStyle":"${"a".repeat(33)}"}"""),
            "unknown language" to change(ash, """{"language":"fr"}"""),
            "unknown theme" to change(ash, """{"theme":"johto"}"""),
            "theme not bought" to change(ash, """{"theme":"cinnabar"}"""),
            "without session" to change(null, """{"trainerSprite":"red"}"""),
            "unchanged" to me(ash),
        )

        assertMatchesSnapshot("trainer-rejected", exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
    }

    private suspend fun ApplicationTestBuilder.me(token: String) =
        client.get("/api/auth/me") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.change(token: String?, body: String) =
        client.patch("/api/trainer") {
            contentType(ContentType.Application.Json)
            token?.let { bearerAuth(it) }
            setBody(body)
        }.describe()
}
