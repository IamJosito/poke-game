package dev.pokegame.users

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
import kotlin.test.assertContains
import kotlin.test.assertEquals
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
            "choose the free sounds" to change(ash, """{"soundStyle":"aventura"}"""),
            "stored" to me(ash),
            "other user" to me(misty),
        )

        assertEquals("""
            new user -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            choose sprite -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"leaf-gen3","cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            choose style -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"leaf-gen3","cardStyle":"classic","language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            both -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"red","cardStyle":"midnight","language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            choose language -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"red","cardStyle":"midnight","language":"es","theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            choose the free theme -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"red","cardStyle":"midnight","language":"es","theme":"kanto","soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            choose the free sounds -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"red","cardStyle":"midnight","language":"es","theme":"kanto","soundStyle":"aventura","role":"USER","alwaysShiny":false,"showLastSeen":true}
            stored -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"red","cardStyle":"midnight","language":"es","theme":"kanto","soundStyle":"aventura","role":"USER","alwaysShiny":false,"showLastSeen":true}
            other user -> 200 {"id":2,"username":"misty","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
        """.trimIndent(), exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
    }

    @Test
    fun `hiding the last connection stays in the account`() = withApi {
        val ash = registerAndGetToken("ash")

        assertContains(me(ash), """"showLastSeen":true""")
        assertContains(change(ash, """{"showLastSeen":false}"""), """"showLastSeen":false""")
        // Something else changes, and it does not
        assertContains(change(ash, """{"language":"es"}"""), """"showLastSeen":false""")
        assertContains(me(ash), """"showLastSeen":false""")
        assertContains(change(ash, """{"showLastSeen":true}"""), """"showLastSeen":true""")
    }

    @Test
    fun `invalid changes are rejected`() = withApi {
        val ash = registerAndGetToken("ash")

        val exchanges = listOf(
            "nothing" to change(ash, "{}"),
            "sprite with a path" to change(ash, """{"trainerSprite":"../red"}"""),
            "sprite of a rival" to change(ash, """{"trainerSprite":"erika"}"""),
            "empty style" to change(ash, """{"cardStyle":""}"""),
            "too long style" to change(ash, """{"cardStyle":"${"a".repeat(33)}"}"""),
            "unknown language" to change(ash, """{"language":"fr"}"""),
            "unknown theme" to change(ash, """{"theme":"johto"}"""),
            "theme not bought" to change(ash, """{"theme":"cinnabar"}"""),
            "unknown sound style" to change(ash, """{"soundStyle":"jazz"}"""),
            "sound style not bought" to change(ash, """{"soundStyle":"calma"}"""),
            "without session" to change(null, """{"trainerSprite":"red"}"""),
            "unchanged" to me(ash),
        )

        assertEquals("""
            nothing -> 400 {"error":"trainerSprite, cardStyle, language, theme, soundStyle or showLastSeen is required"}
            sprite with a path -> 400 {"error":"trainerSprite is not valid"}
            sprite of a rival -> 400 {"error":"trainerSprite is not valid"}
            empty style -> 400 {"error":"cardStyle is not valid"}
            too long style -> 400 {"error":"cardStyle is not valid"}
            unknown language -> 400 {"error":"language must be one of en, es"}
            unknown theme -> 400 {"error":"theme must be one of kanto, lavender, forest, cerulean, cinnabar, league, fuchsia, saffron, safari, rocket, iridescent"}
            theme not bought -> 403 {"error":"Buy it in the shop first"}
            unknown sound style -> 400 {"error":"soundStyle must be one of aventura, calma, neon"}
            sound style not bought -> 403 {"error":"Buy it in the shop first"}
            without session -> 401 {"error":"login required"}
            unchanged -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
        """.trimIndent(), exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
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
