package dev.pokegame.effects

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.server.testing.ApplicationTestBuilder
import kotlin.test.assertEquals
import kotlin.test.Test

class EffectRoutesTest {
    @Test
    fun `each user keeps the effects they have seen, on any device`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")

        val exchanges = listOf(
            "new user" to seen(ash),
            "first" to see(ash, """["impact.flash","flight.arc","burst.fountain"]"""),
            "again, with a new one" to see(ash, """["impact.flash","impact.quake","impact.quake"]"""),
            "nothing new" to see(ash, "[]"),
            "another device" to seen(ash),
            "other user" to seen(misty),
        )

        assertEquals("""
            new user -> 200 {"effects":[]}
            first -> 200 {"effects":["burst.fountain","flight.arc","impact.flash"]}
            again, with a new one -> 200 {"effects":["burst.fountain","flight.arc","impact.flash","impact.quake"]}
            nothing new -> 200 {"effects":["burst.fountain","flight.arc","impact.flash","impact.quake"]}
            another device -> 200 {"effects":["burst.fountain","flight.arc","impact.flash","impact.quake"]}
            other user -> 200 {"effects":[]}
        """.trimIndent(), exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
    }

    @Test
    fun `unknown effects and visitors are turned away`() = withApi {
        val ash = registerAndGetToken("ash")
        // Each one well formed, but more than a request takes
        val tooMany = ('a'..'z').flatMap { a -> ('a'..'c').map { b -> "\"impact.$a$b\"" } }
            .take(MAX_EFFECTS_PER_REQUEST + 1).joinToString(",")

        val exchanges = listOf(
            "unknown kind" to see(ash, """["sound.boom"]"""),
            "not a style" to see(ash, """["impact.Flash<script>"]"""),
            "too many" to see(ash, "[$tooMany]"),
            "without session, reading" to client.get("/api/effects").describe(),
            "without session, writing" to postJson("/api/effects", """{"effects":["impact.flash"]}""").describe(),
            "unchanged" to seen(ash),
        )

        assertEquals("""
            unknown kind -> 400 {"error":"Unknown throw effects"}
            not a style -> 400 {"error":"Unknown throw effects"}
            too many -> 400 {"error":"Unknown throw effects"}
            without session, reading -> 401 {"error":"login required"}
            without session, writing -> 401 {"error":"login required"}
            unchanged -> 200 {"effects":[]}
        """.trimIndent(), exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
    }

    private suspend fun ApplicationTestBuilder.seen(token: String) =
        client.get("/api/effects") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.see(token: String, effects: String) =
        postJson("/api/effects", """{"effects":$effects}""", token).describe()
}
