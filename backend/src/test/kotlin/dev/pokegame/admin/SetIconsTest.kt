package dev.pokegame.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.response.respondBytes
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import kotlinx.coroutines.runBlocking
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class SetIconsTest {
    @Test
    fun `icons are downloaded, cut short when too big, and redirects are not followed`() = runBlocking {
        val server = embeddedServer(Netty, port = 0) {
            routing {
                get("/sprites/a.png") { call.respondBytes(byteArrayOf(1, 2, 3)) }
                get("/huge.png") { call.respondBytes(ByteArray(MAX_ICON_BYTES * 2)) }
                get("/moved.png") { call.respondRedirect("/sprites/a.png") }
                get("/missing.png") { call.respondBytes(ByteArray(0), status = HttpStatusCode.NotFound) }
            }
        }.start()
        try {
            val icons = GithubIconDownloader("http://localhost:${server.engine.resolvedConnectors().first().port}")

            assertContentEquals(byteArrayOf(1, 2, 3), icons.download("sprites/a.png"))
            assertEquals(MAX_ICON_BYTES + 1, icons.download("huge.png").size)
            assertFailsWith<IconUnavailableException> { icons.download("moved.png") }
            assertFailsWith<IconUnavailableException> { icons.download("missing.png") }
        } finally {
            server.stop()
        }
        assertFailsWith<IconUnavailableException> { GithubIconDownloader("http://localhost:1").download("a.png") }
        Unit
    }
}
